#!/usr/bin/env python3
"""Compile the compact story sources in docs/story_src/*.txt into the JSON files of SPEC.md.

Usage:  python3 tools/story_build.py            (builds every source file found)

Source format (one node per block, blocks separated by a blank line):

    # comment line (ignored anywhere)
    !chapter ch1 | الفصل الأول | الاستيقاظ | c1      <- first line of a chapter file: id | title | subtitle | id prefix
    !ending echo | الصدى | subtitle | e_echo         <- starts an ending (endings.txt may hold several)

    = label            node id = <prefix>_<label>  (unlabeled blocks get <prefix>_<NNN>)
    @ scene pods; lights dark; music ambient; sfx pod_open,heartbeat; stage layla,karim   ("stage -" clears)
    + trust layla 10; sus karim 5; clue 4; flag door_opened true; kill karim; oxygen 120 expire_label; oxygen_stop; fx shake
    ? <cond> else <label>          node condition
    yusuf/smile: النص هنا          speaker[/expr]: text
    -> label                       next
    * text -> label ~ if: <cond> ~ hint: locked hint ~ do: trust layla 5; flag x true
    timer 12 0
    explore: prompt
    spot obj -> label ~ if: <cond> ~ once
    exit label text -> label ~ min: 2
    puzzle {json}                  raw puzzle object; "success"/"skip" may be labels
    slip <clue> <window> <caught label> <missed label>
    back | next_chapter | ending | end
    %survivors yusuf               macro: hidden nodes that set stage to the living of layla/karim/hashim (+ extra ids)

Conditions: atoms joined by && (all) or || (any), not both. Atom: var op value | !var | var
    e.g.  trust.layla>=70 && alive.hashim && flags.first_ally==yusuf && !clue.3
A block with no explicit flow falls through to the next block.
"""
import json, re, sys, glob, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SPEAKERS = ['narrator', 'player', 'guardian', 'layla', 'karim', 'hashim', 'yusuf', 'radio']
SPK_RE = re.compile(r'^(%s)(?:/(\w+))?:\s*(.*)$' % '|'.join(SPEAKERS))
OP_RE = re.compile(r'^([\w.]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$')


def val(s):
    s = s.strip()
    if s == 'true': return True
    if s == 'false': return False
    if re.fullmatch(r'-?\d+', s): return int(s)
    return s


def atom(a):
    a = a.strip()
    if a.startswith('!') and not a.startswith('!='):
        return {'not': atom(a[1:])}
    m = OP_RE.match(a)
    if m:
        return {'var': m.group(1), 'op': m.group(2), 'value': val(m.group(3))}
    return {'var': a, 'op': '==', 'value': True}


def cond(s):
    s = s.strip()
    if '&&' in s and '||' in s: raise ValueError('mixed && and || in ' + s)
    if '&&' in s: return {'all': [atom(x) for x in s.split('&&')]}
    if '||' in s: return {'any': [atom(x) for x in s.split('||')]}
    return atom(s)


class Book:
    def __init__(self, prefix):
        self.prefix = prefix
        self.nodes = {}
        self.order = []
        self.n = 0

    def rid(self, label):
        label = label.strip()
        if label.startswith(self.prefix + '_'): return label
        return f'{self.prefix}_{label}'


def effects(s, book):
    out = []
    for part in s.split(';'):
        p = part.split()
        if not p: continue
        k = p[0]
        if k in ('trust', 'sus', 'suspicion'):
            out.append({'do': 'trust' if k == 'trust' else 'suspicion', 'who': p[1], 'by': int(p[2])})
        elif k == 'clue': out.append({'do': 'clue', 'id': int(p[1])})
        elif k == 'flag': out.append({'do': 'flag', 'name': p[1], 'value': val(' '.join(p[2:]))})
        elif k == 'kill': out.append({'do': 'kill', 'who': p[1]})
        elif k == 'oxygen': out.append({'do': 'oxygen', 'seconds': int(p[1]), 'expire': book.rid(p[2])})
        elif k == 'oxygen_stop': out.append({'do': 'oxygen_stop'})
        elif k == 'fx': out.append({'do': 'fx', 'name': p[1]})
        else: raise ValueError('bad effect ' + part)
    return out


def split_opts(s):
    parts = [x.strip() for x in s.split(' ~ ')]
    head, opts = parts[0], {}
    for o in parts[1:]:
        if ':' in o:
            k, v = o.split(':', 1); opts[k.strip()] = v.strip()
        else: opts[o] = True
    return head, opts


def arrow(head):
    if '->' not in head: raise ValueError('missing -> in ' + head)
    a, b = head.rsplit('->', 1)
    return a.strip(), b.strip()


def compile_blocks(blocks, book):
    pending_links = []  # node ids that fall through
    for blk in blocks:
        mlabel = None
        if blk[0].startswith('= ') and len(blk) > 1 and blk[1].startswith('%survivors'):
            mlabel = book.rid(blk[0][2:]); blk = blk[1:]
        if blk[0].startswith('%survivors'):
            extra = blk[0].split()[1:]
            base = f'{book.prefix}_sv{book.n:03d}'; book.n += 1
            ids = [base + s for s in 'abcd']
            if mlabel: ids[0] = mlabel
            combos = [
                ('alive.layla && alive.karim && alive.hashim', ['layla', 'karim', 'hashim']),
                ('!alive.layla', ['karim', 'hashim']),
                ('!alive.karim', ['layla', 'hashim']),
                (None, ['layla', 'karim']),   # hashim dead
            ]
            for i, (c, st) in enumerate(combos):
                n = {'stage': st + extra}
                if c:
                    n['if'] = cond(c); n['else'] = ids[i + 1]
                book.nodes[ids[i]] = n; book.order.append(ids[i])
            for lid in pending_links: book.nodes[lid]['next'] = ids[0]
            pending_links = [ids[0], ids[1], ids[2], ids[3]]
            continue
        node = {}
        label = None
        lines = blk
        if lines[0].startswith('= '):
            label = lines[0][2:].strip(); lines = lines[1:]
        nid = book.rid(label) if label else f'{book.prefix}_n{book.n:03d}'
        book.n += 1
        if nid in book.nodes: raise ValueError('duplicate ' + nid)
        flow = False
        explore = None
        for ln in lines:
            m = SPK_RE.match(ln)
            if m:
                node['speaker'] = m.group(1)
                if m.group(2): node['expr'] = m.group(2)
                node['text'] = m.group(3).replace('\\n', '\n')
            elif ln.startswith('@ '):
                for kv in ln[2:].split(';'):
                    kv = kv.strip()
                    if not kv: continue
                    k, _, v = kv.partition(' ')
                    v = v.strip()
                    if k == 'stage': node['stage'] = [] if v in ('', '-') else [x.strip() for x in v.split(',')]
                    elif k == 'sfx': node['sfx'] = v.split(',') if ',' in v else v
                    else: node[k] = v
            elif ln.startswith('+ '):
                node.setdefault('effects', []).extend(effects(ln[2:], book))
            elif ln.startswith('? '):
                c, e = ln[2:].rsplit(' else ', 1)
                node['if'] = cond(c); node['else'] = book.rid(e)
            elif ln.startswith('-> '):
                node['next'] = book.rid(ln[3:]); flow = True
            elif ln.startswith('* '):
                head, o = split_opts(ln[2:])
                t, tgt = arrow(head)
                ch = {'text': t, 'next': book.rid(tgt)}
                if 'if' in o: ch['if'] = cond(o['if'])
                if 'hint' in o: ch['locked_hint'] = o['hint']
                if 'do' in o: ch['effects'] = effects(o['do'], book)
                node.setdefault('choices', []).append(ch); flow = True
            elif ln.startswith('timer '):
                _, s, d = ln.split(); node['timer'] = {'seconds': int(s), 'default': int(d)}
            elif ln.startswith('explore:'):
                explore = {'prompt': ln[8:].strip(), 'spots': []}; node['explore'] = explore; flow = True
            elif ln.startswith('spot '):
                head, o = split_opts(ln[5:])
                obj, tgt = arrow(head)
                sp = {'obj': obj, 'next': book.rid(tgt)}
                if 'if' in o: sp['if'] = cond(o['if'])
                if 'once' in o: sp['once'] = True
                explore['spots'].append(sp)
            elif ln.startswith('exit '):
                head, o = split_opts(ln[5:])
                lab, tgt = arrow(head)
                ex = {'label': lab, 'next': book.rid(tgt)}
                if 'min' in o: ex['min_seen'] = int(o['min'])
                explore['exit'] = ex
            elif ln.startswith('puzzle '):
                p = json.loads(ln[7:])
                p['success'] = book.rid(p['success']); p['skip'] = book.rid(p['skip'])
                node['puzzle'] = p; flow = True
            elif ln.startswith('slip '):
                _, c, w, ca, mi = ln.split()
                node['slip'] = {'clue': int(c), 'window': float(w), 'caught': book.rid(ca), 'missed': book.rid(mi)}; flow = True
            elif ln == 'back': node['back'] = True; flow = True
            elif ln == 'next_chapter': node['next_chapter'] = True; flow = True
            elif ln == 'ending': node['ending'] = 'resolve'; flow = True
            elif ln == 'end': node['end'] = True; flow = True
            else:
                raise ValueError(f'cannot parse line in {nid}: {ln}')
        for lid in pending_links:
            book.nodes[lid]['next'] = nid
        pending_links = []
        book.nodes[nid] = node; book.order.append(nid)
        if not flow:
            pending_links = [nid]
    if pending_links:
        raise ValueError('last block has no flow: ' + ', '.join(pending_links))


def blocks_of(lines):
    blocks, cur = [], []
    for ln in lines:
        s = ln.rstrip()
        if s.lstrip().startswith('#'): continue
        if not s.strip():
            if cur: blocks.append(cur); cur = []
            continue
        cur.append(s.strip())
    if cur: blocks.append(cur)
    return blocks


def build_file(path):
    text = open(path, encoding='utf8').read().splitlines()
    sections, cur = [], None
    for ln in text:
        if ln.startswith('!chapter ') or ln.startswith('!ending '):
            cur = [ln, []]; sections.append(cur)
        elif cur is not None:
            cur[1].append(ln)
    out = []
    for head, body in sections:
        kind, rest = head[1:].split(' ', 1)
        f = [x.strip() for x in rest.split('|')]
        book = Book(f[3])
        bl = blocks_of(body)
        compile_blocks(bl, book)
        start = book.order[0]
        if kind == 'chapter':
            out.append(('chapter', f[0], {'id': f[0], 'title': f[1], 'subtitle': f[2], 'start': start,
                                         'nodes': {k: book.nodes[k] for k in book.order}}))
        else:
            out.append(('ending', f[0], {'title': f[1], 'subtitle': f[2], 'start': start,
                                        'nodes': {k: book.nodes[k] for k in book.order}}))
    return out


def main():
    endings = {}
    for path in sorted(glob.glob(os.path.join(ROOT, 'docs/story_src/*.txt'))):
        try:
            res = build_file(path)
        except Exception as e:
            print(f'ERROR {os.path.basename(path)}: {e}'); sys.exit(1)
        for kind, cid, data in res:
            if kind == 'chapter':
                with open(os.path.join(ROOT, f'data/chapters/{cid}.json'), 'w', encoding='utf8') as fh:
                    json.dump(data, fh, ensure_ascii=False, indent=1)
                print(f'built {cid}: {len(data["nodes"])} nodes')
            else:
                endings[cid] = data
    if endings:
        order = ['echo', 'guest', 'silence', 'last_human', 'copy']
        with open(os.path.join(ROOT, 'data/endings.json'), 'w', encoding='utf8') as fh:
            json.dump({k: endings[k] for k in order if k in endings}, fh, ensure_ascii=False, indent=1)
        print('built endings:', ', '.join(endings))


if __name__ == '__main__':
    main()
