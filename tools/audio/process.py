# Builds assets/audio from downloaded sources. Run with python3 -I.
import subprocess, json, re, os, sys
SRC = '/tmp/claude-0/-home-user-Tt/fe4e341e-2cbc-5e4e-bf89-83dd2056b156/scratchpad/audio-src/'
WORK = '/tmp/claude-0/-home-user-Tt/fe4e341e-2cbc-5e4e-bf89-83dd2056b156/scratchpad/work/'
OUT = '/home/user/-/assets/audio/'
S = lambda p: SRC + p
STEAM = lambda n: S(f'steam/x/steam hisses - Marker #{n}.wav')
REV = 'aecho=0.8:0.6:60|130|210:0.35|0.25|0.15'          # small metal room
HULL = 'aecho=0.8:0.7:90|230|410|700:0.4|0.3|0.2|0.12'    # big hull
# id: (kind, inputs, filter_complex producing [o], seconds)
JOBS = {
 'footsteps': ('sfx', [S('steps/metal_steps.ogg')], f'[0]atrim=0:1.75,asetpts=PTS-STARTPTS,lowpass=6000,{REV},afade=t=out:st=1.5:d=0.3[o]'),
 'running': ('sfx', [S('steps/metal_steps.ogg')], f'[0]silenceremove=start_periods=1:start_threshold=-45dB,atrim=2:6,asetpts=PTS-STARTPTS,asetrate=48000*1.15,aresample=48000,atempo=2.0,{REV},afade=t=out:st=1.4:d=0.3,atrim=0:1.75,asetpts=PTS-STARTPTS[o]'),
 'door_open': ('sfx', [S('mw/x/metal_open_01.ogg'), STEAM(2)],
   f'[0]asetrate=48000*0.7,aresample=48000,lowpass=5000[a];[1]atrim=0:0.95,asetpts=PTS-STARTPTS,asetrate=44100*0.85,aresample=48000,highpass=300,volume=0.5,adelay=150|150[b];[a][b]amix=inputs=2:normalize=0,{HULL},afade=t=out:st=1.9:d=0.5,atrim=0:2.4,asetpts=PTS-STARTPTS[o]'),
 'door_slam': ('sfx', [S('mw/x/metal_slam_01.ogg')], f'[0]asetrate=48000*0.6,aresample=48000,lowpass=4000,{HULL},afade=t=out:st=1.8:d=0.6,atrim=0:2.4,asetpts=PTS-STARTPTS[o]'),
 'door_lock': ('sfx', [S('mw/x/metal_close_01.ogg')], '[0]asetrate=48000*0.8,aresample=48000,lowpass=5000,atrim=0:0.9,asetpts=PTS-STARTPTS[a];sine=f=1320:d=0.12,volume=0.25,afade=t=out:st=0.08:d=0.04,adelay=650|650[b];[a][b]amix=inputs=2:normalize=0,aecho=0.8:0.5:70:0.25,apad=pad_dur=0.3,afade=t=out:st=0.95:d=0.25,atrim=0:1.2,asetpts=PTS-STARTPTS[o]'),
 'metal_groan': ('sfx', [S('mw/x/metal_sheet_03.ogg'), S('rumble/deep_rumble.ogg')],
   f'[0]asetrate=48000*0.22,aresample=48000,lowpass=1800,highpass=50[a];[1]atrim=10:14,asetpts=PTS-STARTPTS,volume=0.6[b];[a][b]amix=inputs=2:normalize=0,{HULL},afade=t=in:d=0.4,afade=t=out:st=2.8:d=1.0,atrim=0:3.8,asetpts=PTS-STARTPTS[o]'),
 'water_drip': ('sfx', [S('drip/drip.wav')], '[0]atrim=0.15:1.45,asetpts=PTS-STARTPTS,aecho=0.8:0.5:180|370:0.3|0.15,afade=t=out:st=1.1:d=0.3,atrim=0:1.4,asetpts=PTS-STARTPTS[o]'),
 'heartbeat': ('sfx', [S('heart/heartbeat.flac')], '[0]silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:1.4,asetpts=PTS-STARTPTS,lowpass=900,afade=t=out:st=1.1:d=0.3[o]'),
 'breath': ('sfx', [S('breath/ghostbreath.flac')], '[0]silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:3.0,asetpts=PTS-STARTPTS,highpass=120,afade=t=in:d=0.15,afade=t=out:st=2.4:d=0.6[o]'),
 'pod_open': ('sfx', [STEAM(1), S('mw/x/lock_open_01.ogg')],
   '[1]asetrate=48000*0.75,aresample=48000,lowpass=4500[a];[0]atrim=0:1.0,asetpts=PTS-STARTPTS,aresample=48000,volume=0.8,adelay=250|250[b];[a][b]amix=inputs=2:normalize=0,aecho=0.8:0.5:80|170:0.3|0.2,afade=t=out:st=1.2:d=0.4,atrim=0:1.6,asetpts=PTS-STARTPTS[o]'),
 'oxygen_hiss': ('sfx', [STEAM(3)], '[0]atrim=0:1.0,asetpts=PTS-STARTPTS,asetrate=44100*0.9,aresample=48000,afade=t=in:d=0.05,afade=t=out:st=0.75:d=0.35,atrim=0:1.1,asetpts=PTS-STARTPTS[o]'),
 'static': ('sfx', [S('static/static3.wav')], '[0]atrim=20:20.8,asetpts=PTS-STARTPTS,highpass=200,afade=t=in:d=0.02,afade=t=out:st=0.6:d=0.2[o]'),
 'radio': ('sfx', [S('radio/radio_noise_loop.wav')], '[0]atrim=5:7,asetpts=PTS-STARTPTS,bandpass=f=1500:w=2400:t=h,afade=t=in:d=0.08,afade=t=out:st=1.6:d=0.4[o]'),
 'typing': ('sfx', [S('keys/x/Generated Typing/generated-004_medium.wav')], '[0]silenceremove=start_periods=1:start_threshold=-45dB,atrim=0.2:1.9,asetpts=PTS-STARTPTS,afade=t=out:st=1.4:d=0.3[o]'),
 'page': ('sfx', [S('book/x/book_flip.1.ogg')], '[0]silenceremove=start_periods=1:start_threshold=-45dB,afade=t=out:st=0.6:d=0.15[o]'),
 'vote': ('sfx', [S('sfx100/x/gong_01.ogg')], f'[0]asetrate=48000*0.5,aresample=48000,lowpass=2500,{HULL},afade=t=out:st=2.4:d=0.6,atrim=0:3.0,asetpts=PTS-STARTPTS[o]'),
 'knock': ('sfx', [S('mw/x/metal_hit_02.ogg')],
   '[0]asetrate=48000*0.7,aresample=48000,lowpass=1400,asplit=3[k1][k2][k3];[k2]adelay=330|330[k2d];[k3]adelay=640|640[k3d];[k1][k2d][k3d]amix=inputs=3:normalize=0,aecho=0.8:0.6:110|240:0.35|0.2,apad=pad_dur=0.6,afade=t=out:st=1.3:d=0.4,atrim=0:1.7,asetpts=PTS-STARTPTS[o]'),
 # music
 'menu': ('music', [S('piano/GoshtPiano2.ogg'), S('rumble/underwater_engine.ogg')],
   '[0]aresample=48000,volume=0.9[p];[1]atrim=0:67.8,asetpts=PTS-STARTPTS,aresample=48000,lowpass=300,volume=0.35[r];[p][r]amix=inputs=2:normalize=0:duration=first[o]'),
 'ambient': ('music', [S('rumble/deep_rumble.ogg'), S('drip/drip.wav')],
   '[0]atrim=0:48,asetpts=PTS-STARTPTS,lowpass=900,aresample=48000[r];[1]aresample=48000,atrim=0.15:1.45,asetpts=PTS-STARTPTS,aecho=0.8:0.5:180|370:0.3|0.15,volume=0.5,asplit=3[d1][d2][d3];[d1]adelay=7000|7000[a1];[d2]adelay=21500|21500,asetrate=48000*0.9,aresample=48000[a2];[d3]adelay=36000|36000[a3];[r][a1][a2][a3]amix=inputs=4:normalize=0:duration=first[o]'),
}
LAYERS = {
 'deep': ([S('rumble/underwater_engine.ogg')], '[0]atrim=20:50,asetpts=PTS-STARTPTS,lowpass=400,aresample=48000[o]'),
}

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: print(' '.join(cmd)); print(r.stderr[-2000:]); sys.exit(1)
    return r.stderr

def loud(path):
    e = run(['ffmpeg','-nostats','-i',path,'-af','ebur128=peak=true','-f','null','-'])
    I = float(re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', e)[-1]) if re.findall(r'I:\s+(-?[\d.]+) LUFS', e) else -70
    P = float(re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', e)[-1])
    return I, P

manifest = {'sfx': {}, 'music': {}, 'layers': {}}
def build(id_, kind, inputs, fc):
    sub = 'sfx' if kind == 'sfx' else 'music'
    raw = WORK + id_ + '.raw.wav'
    cmd = ['ffmpeg','-v','error','-y']
    for i in inputs: cmd += ['-i', i]
    ch = '2' if kind == 'music' else '1'
    run(cmd + ['-filter_complex', fc, '-map', '[o]', '-ac', ch, '-ar', '48000', raw])
    if kind != 'sfx':   # seamless loop: crossfade the tail into the head (2 s)
        lp = WORK + id_ + '.loop.wav'
        run(['ffmpeg','-v','error','-y','-i',raw,'-i',raw,'-filter_complex','[1]atrim=0:2,asetpts=PTS-STARTPTS[h];[0]atrim=start=2,asetpts=PTS-STARTPTS[body];[body][h]acrossfade=d=2:c1=qsin:c2=qsin[o]','-map','[o]',lp])
        raw = lp
    I, P = loud(raw)
    target = {'static':-20.0,'radio':-18.0,'breath':-17.0,'oxygen_hiss':-17.0}.get(id_, -14.0 if kind == 'sfx' else -16.0)
    gain = target - I
    gain = min(gain, -1.5 - P + 8)   # allow limiter to catch up to 6 dB of overshoot
    fin = WORK + id_ + '.wav'
    run(['ffmpeg','-v','error','-y','-i',raw,'-af',f'volume={gain:.2f}dB,alimiter=limit=0.84:level=false:attack=2:release=50','-ar','48000',fin])
    I2, P2 = loud(fin)
    base = OUT + f'{sub}/{id_}'
    br = '80k' if kind == 'music' else '48k'
    run(['ffmpeg','-v','error','-y','-i',fin,'-c:a','libopus','-b:a',br,'-vbr','on', base + '.ogg'])
    run(['ffmpeg','-v','error','-y','-i',fin,'-c:a','libmp3lame','-b:a', '112k' if kind=='music' else '64k', base + '.mp3'])
    key = 'sfx' if kind == 'sfx' else ('music' if kind == 'music' else 'layers')
    manifest[key][id_] = [f'{sub}/{id_}.ogg', f'{sub}/{id_}.mp3']
    print(f'{id_:12s} I={I:6.1f} -> {I2:6.1f} LUFS  peak {P2:5.1f} dBFS  {os.path.getsize(base+".ogg")//1024}K ogg {os.path.getsize(base+".mp3")//1024}K mp3')

for k, (kind, ins, fc) in JOBS.items(): build(k, kind, ins, fc)
for k, (ins, fc) in LAYERS.items(): build(k, 'layer', ins, fc)
json.dump(manifest, open(OUT + 'manifest.json', 'w'), indent=1)
