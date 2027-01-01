import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AudioLines, CircleHelp, Disc3, Headphones, Pause, Play, RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import './App.css';

const STORAGE_KEY = 'pocket-groove-pattern-v1';
const STEPS = 16;

type Track = {
  id: string;
  name: string;
  shortName: string;
  color: string;
  steps: boolean[];
};

const clubPattern: Track[] = [
  { id: 'kick', name: 'Kick', shortName: 'KICK', color: '#f16b43', steps: [true, false, false, false, false, false, true, false, true, false, false, false, false, false, true, false] },
  { id: 'snare', name: 'Snare', shortName: 'SNARE', color: '#d9a83e', steps: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false] },
  { id: 'clap', name: 'Clap', shortName: 'CLAP', color: '#d98172', steps: [false, false, false, false, false, false, false, false, false, false, false, false, true, false, false, false] },
  { id: 'hat', name: 'Closed hat', shortName: 'CLOSED HAT', color: '#8faf83', steps: [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false] },
  { id: 'open', name: 'Open hat', shortName: 'OPEN HAT', color: '#87a8c0', steps: [false, false, false, false, false, false, true, false, false, false, false, false, false, false, true, false] },
];

const rockPattern: Track[] = [
  { id: 'kick', name: 'Kick', shortName: 'KICK', color: '#f16b43', steps: [true, false, false, false, false, false, true, false, true, false, false, false, true, false, false, false] },
  { id: 'snare', name: 'Snare', shortName: 'SNARE', color: '#d9a83e', steps: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false] },
  { id: 'clap', name: 'Clap', shortName: 'CLAP', color: '#d98172', steps: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false] },
  { id: 'hat', name: 'Closed hat', shortName: 'CLOSED HAT', color: '#8faf83', steps: [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true] },
  { id: 'open', name: 'Open hat', shortName: 'OPEN HAT', color: '#87a8c0', steps: [false, false, false, false, false, false, true, false, false, false, false, false, false, false, true, false] },
];

function copyPattern(pattern: Track[]) {
  return pattern.map((track) => ({ ...track, steps: [...track.steps] }));
}

function loadPattern(): Track[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Track[];
      if (Array.isArray(parsed) && parsed.length === clubPattern.length &&
          parsed.every((track) => Array.isArray(track.steps) && track.steps.length === STEPS)) {
        return parsed;
      }
    }
  } catch {
    // A malformed saved pattern should not prevent the machine from opening.
  }
  return copyPattern(clubPattern);
}

export default function App() {
  const [tracks, setTracks] = useState<Track[]>(loadPattern);
  const [bpm, setBpm] = useState(103);
  const [swing, setSwing] = useState(0);
  const [volume, setVolume] = useState(72);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [activePreset, setActivePreset] = useState<'club' | 'rock' | null>('club');
  const audioContext = useRef<AudioContext | null>(null);
  const masterGain = useRef<GainNode | null>(null);
  const noiseBuffer = useRef<AudioBuffer | null>(null);
  const tracksRef = useRef(tracks);
  const bpmRef = useRef(bpm);
  const swingRef = useRef(swing);
  const volumeRef = useRef(volume);
  const playingRef = useRef(false);
  const nextStepRef = useRef(0);
  const nextTimeRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const visualTimersRef = useRef<number[]>([]);

  useEffect(() => { tracksRef.current = tracks; }, [tracks]);
  useEffect(() => { bpmRef.current = bpm; }, [bpm]);
  useEffect(() => { swingRef.current = swing; }, [swing]);
  useEffect(() => {
    volumeRef.current = volume;
    if (masterGain.current && audioContext.current) {
      masterGain.current.gain.setTargetAtTime(volume / 100, audioContext.current.currentTime, 0.015);
    }
  }, [volume]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks)); } catch {}
  }, [tracks]);

  const getAudio = () => {
    if (!audioContext.current) {
      const context = new AudioContext();
      const master = context.createGain();
      master.gain.value = volumeRef.current / 100;
      master.connect(context.destination);
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      audioContext.current = context;
      masterGain.current = master;
      noiseBuffer.current = buffer;
    }
    if (audioContext.current.state === 'suspended') void audioContext.current.resume();
    return audioContext.current;
  };

  const triggerSound = (id: string, time: number) => {
    const context = audioContext.current;
    const output = masterGain.current;
    if (!context || !output) return;
    const envelope = context.createGain();
    envelope.connect(output);

    if (id === 'kick') {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, time);
      osc.frequency.exponentialRampToValueAtTime(48, time + 0.16);
      envelope.gain.setValueAtTime(0.9, time);
      envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
      osc.connect(envelope);
      osc.start(time);
      osc.stop(time + 0.25);
      return;
    }

    const source = context.createBufferSource();
    source.buffer = noiseBuffer.current;
    const filter = context.createBiquadFilter();
    filter.type = id === 'snare' || id === 'clap' ? 'bandpass' : 'highpass';
    filter.frequency.value = id === 'snare' ? 1800 : id === 'clap' ? 1300 : 6800;
    if (id === 'snare') filter.Q.value = 0.7;
    const duration = id === 'open' ? 0.26 : id === 'clap' ? 0.16 : 0.095;
    const level = id === 'hat' ? 0.18 : id === 'open' ? 0.23 : id === 'clap' ? 0.28 : 0.38;
    envelope.gain.setValueAtTime(level, time);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
    source.connect(filter);
    filter.connect(envelope);
    source.start(time);
    source.stop(time + duration + 0.01);

    if (id === 'snare') {
      const body = context.createOscillator();
      const bodyGain = context.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(190, time);
      bodyGain.gain.setValueAtTime(0.28, time);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
      body.connect(bodyGain);
      bodyGain.connect(output);
      body.start(time);
      body.stop(time + 0.11);
    }
    if (id === 'clap') {
      [0, 0.018, 0.036].forEach((offset, index) => {
        const clapGain = context.createGain();
        clapGain.gain.setValueAtTime(0.2 / (index + 1), time + offset);
        clapGain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.035);
        const clapNoise = context.createBufferSource();
        const clapFilter = context.createBiquadFilter();
        clapNoise.buffer = noiseBuffer.current;
        clapFilter.type = 'bandpass';
        clapFilter.frequency.value = 1400;
        clapNoise.connect(clapFilter);
        clapFilter.connect(clapGain);
        clapGain.connect(output);
        clapNoise.start(time + offset);
        clapNoise.stop(time + offset + 0.04);
      });
    }
  };

  useEffect(() => {
    if (!isPlaying) {
      playingRef.current = false;
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = null;
      visualTimersRef.current.forEach(window.clearTimeout);
      visualTimersRef.current = [];
      setCurrentStep(-1);
      return;
    }

    const context = getAudio();
    playingRef.current = true;
    nextStepRef.current = 0;
    nextTimeRef.current = context.currentTime + 0.06;
    const schedule = () => {
      const now = context.currentTime;
      while (nextTimeRef.current < now + 0.12) {
        const step = nextStepRef.current;
        const baseStep = 60 / bpmRef.current / 4;
        const stepTime = nextTimeRef.current + (step % 4 === 2 ? baseStep * (swingRef.current / 100) : 0);
        tracksRef.current.forEach((track) => {
          if (track.steps[step]) triggerSound(track.id, stepTime);
        });
        const delay = Math.max(0, (stepTime - now) * 1000);
        const visualTimer = window.setTimeout(() => {
          visualTimersRef.current = visualTimersRef.current.filter((timer) => timer !== visualTimer);
          if (playingRef.current) setCurrentStep(step);
        }, delay);
        visualTimersRef.current.push(visualTimer);
        nextTimeRef.current += baseStep;
        nextStepRef.current = (step + 1) % STEPS;
      }
    };
    timerRef.current = window.setInterval(schedule, 20);
    schedule();
    return () => {
      playingRef.current = false;
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = null;
      visualTimersRef.current.forEach(window.clearTimeout);
      visualTimersRef.current = [];
    };
  }, [isPlaying]);

  const toggleStep = (trackId: string, step: number) => {
    setActivePreset(null);
    setTracks((previous) => previous.map((track) =>
      track.id === trackId
        ? { ...track, steps: track.steps.map((on, index) => index === step ? !on : on) }
        : track
    ));
  };

  const loadPreset = (preset: 'club' | 'rock') => {
    setTracks(copyPattern(preset === 'club' ? clubPattern : rockPattern));
    setBpm(preset === 'club' ? 103 : 94);
    setActivePreset(preset);
  };

  const clearPattern = () => {
    setActivePreset(null);
    setTracks((previous) => previous.map((track) => ({ ...track, steps: Array(STEPS).fill(false) })));
  };

  const randomize = () => {
    setActivePreset(null);
    setTracks((previous) => previous.map((track) => ({
      ...track,
      steps: Array.from({ length: STEPS }, (_, step) => {
        if (track.id === 'kick') return step % 4 === 0 || (step % 8 === 6 && Math.random() < 0.5);
        if (track.id === 'snare') return step % 8 === 4 || (step % 8 === 0 && Math.random() < 0.2);
        if (track.id === 'hat') return step % 2 === 0 || Math.random() < 0.16;
        return Math.random() < (track.id === 'clap' ? 0.09 : 0.12);
      }),
    })));
  };

  const start = () => {
    getAudio();
    setIsPlaying(true);
  };

  return (
    <main className="machine-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Pocket Groove home">
          <span className="brand-mark"><AudioLines size={19} strokeWidth={2.2} /></span>
          <span>POCKET<span className="brand-light">GROOVE</span></span>
        </a>
        <div className="topbar-right">
          <span className="live-dot" />
          <span>16-STEP RHYTHM LAB</span>
          <button className="icon-button help-button" aria-label="About this drum machine" title="Sounds are synthesized in your browser">
            <CircleHelp size={17} />
          </button>
        </div>
      </header>

      <section className="intro">
        <div className="eyebrow"><span>01</span> THE POCKET MACHINE</div>
        <h1>Make a little <em>noise.</em></h1>
        <p>A tight, steady pocket with room to make it your own. Tap the grid, set the tempo, and let it roll.</p>
      </section>

      <section className="deck" aria-label="Drum machine">
        <div className="deck-top">
          <div className="deck-label">
            <span className="deck-icon"><Disc3 size={21} /></span>
            <div><strong>RHYTHM SEQUENCER</strong><small>4/4 · 16 STEPS · ONE BAR</small></div>
          </div>
          <div className={`playing-status ${isPlaying ? 'is-playing' : ''}`}>
            <span className="status-light" />{isPlaying ? 'IN THE POCKET' : 'READY WHEN YOU ARE'}
          </div>
        </div>

        <div className="transport">
          <button className={`play-button ${isPlaying ? 'is-playing' : ''}`} onClick={() => isPlaying ? setIsPlaying(false) : start()} aria-label={isPlaying ? 'Stop playback' : 'Start playback'}>
            {isPlaying ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
          </button>
          <div className="tempo-control">
            <div className="control-heading"><span>TEMPO</span><span className="tempo-value">{bpm}<small> BPM</small></span></div>
            <input aria-label="Tempo in beats per minute" type="range" min="60" max="160" value={bpm} onChange={(event) => { setBpm(Number(event.target.value)); setActivePreset(null); }} />
            <div className="range-ends"><span>60</span><span>160</span></div>
          </div>
          <div className="swing-control">
            <div className="control-heading"><span>SWING</span><span className="swing-value">{swing}<small>%</small></span></div>
            <input aria-label="Swing amount" type="range" min="0" max="35" value={swing} onChange={(event) => setSwing(Number(event.target.value))} />
            <div className="range-ends"><span>STRAIGHT</span><span>LOOSE</span></div>
          </div>
          <div className="volume-control">
            <div className="volume-heading"><Volume2 size={16} /><span>LEVEL</span></div>
            <input aria-label="Master volume" type="range" min="0" max="100" value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
          </div>
        </div>

        <div className="sequencer-wrap">
          <div className="grid-header">
            <div className="track-column-label">SOUND</div>
            <div className="step-numbers" aria-hidden="true">
              {Array.from({ length: STEPS }, (_, step) => <span key={step} className={step % 4 === 0 ? 'beat-number' : ''}>{step % 4 === 0 ? step / 4 + 1 : '·'}</span>)}
            </div>
          </div>
          <div className="sequencer">
            {tracks.map((track) => (
              <div className="track-row" key={track.id}>
                <div className="track-label">
                  <span className="track-dot" style={{ backgroundColor: track.color }} />
                  <span className="track-full-name">{track.name}</span>
                  <span className="track-short-name">{track.shortName}</span>
                </div>
                <div className="steps-grid">
                  {track.steps.map((on, step) => (
                    <button
                      key={step}
                      className={`step-button ${on ? 'step-on' : ''} ${currentStep === step ? 'step-current' : ''} ${step % 4 === 0 ? 'step-downbeat' : ''}`}
                      style={{ '--track-color': track.color } as CSSProperties}
                      onClick={() => toggleStep(track.id, step)}
                      aria-label={`${track.name}, step ${step + 1}, ${on ? 'on' : 'off'}`}
                      aria-pressed={on}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="bar-marker"><span>1 BAR</span><span>LOOPING SEQUENCE</span></div>
        </div>

        <div className="deck-bottom">
          <div className="presets">
            <span className="bottom-label">STARTING POCKET</span>
            <button className={`preset-button ${activePreset === 'club' ? 'selected' : ''}`} onClick={() => loadPreset('club')}><span className="preset-marker" />Steady funk</button>
            <button className={`preset-button ${activePreset === 'rock' ? 'selected' : ''}`} onClick={() => loadPreset('rock')}><span className="preset-marker" />Heavy pocket</button>
          </div>
          <div className="edit-actions">
            <button className="text-button" onClick={randomize}><Shuffle size={14} /> Surprise me</button>
            <button className="text-button" onClick={clearPattern}><RotateCcw size={14} /> Clear</button>
          </div>
        </div>
      </section>

      <footer className="page-footer">
        <span><Headphones size={14} /> HEADPHONES ON, WORLD OFF</span>
        <span>MADE FOR THE JOY OF THE GROOVE</span>
      </footer>
    </main>
  );
}
