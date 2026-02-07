import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Music, Camera, Mic, Play, Pause, Square, Upload, 
  Settings, PenTool, Edit3, Save, Music2, Share2, 
  Keyboard as KeyboardIcon, ChevronUp, ChevronDown,
  Wand2, BookOpen, Trash2, X, Plus
} from 'lucide-react';
import { ScoreRenderer } from './components/ScoreRenderer';
import { 
  Note, Score, AppMode, NotationType, InstrumentType, 
  NoteDuration 
} from './types';
import { audioService } from './services/audioService';
import { geminiService } from './services/geminiService';

// Default Demo Score
const DEMO_SCORE: Score = {
  id: 'demo-1',
  lastModified: Date.now(),
  title: "Twinkle Twinkle Little Star",
  bpm: 100,
  timeSignature: [4, 4],
  keySignature: "C",
  notes: [
    { id: '1', pitch: 'C4', duration: 1, lyric: 'Twin' },
    { id: '2', pitch: 'C4', duration: 1, lyric: 'kle' },
    { id: '3', pitch: 'G4', duration: 1, lyric: 'Twin' },
    { id: '4', pitch: 'G4', duration: 1, lyric: 'kle' },
    { id: '5', pitch: 'A4', duration: 1, lyric: 'Lit' },
    { id: '6', pitch: 'A4', duration: 1, lyric: 'tle' },
    { id: '7', pitch: 'G4', duration: 2, lyric: 'Star' },
    { id: '8', pitch: 'F4', duration: 1, lyric: 'How' },
    { id: '9', pitch: 'F4', duration: 1, lyric: 'I' },
    { id: '10', pitch: 'E4', duration: 1, lyric: 'Won' },
    { id: '11', pitch: 'E4', duration: 1, lyric: 'der' },
    { id: '12', pitch: 'D4', duration: 1, lyric: 'What' },
    { id: '13', pitch: 'D4', duration: 1, lyric: 'You' },
    { id: '14', pitch: 'C4', duration: 2, lyric: 'Are' },
  ]
};

export default function App() {
  // --- State ---
  const [score, setScore] = useState<Score>(DEMO_SCORE);
  const [mode, setMode] = useState<AppMode>(AppMode.Play);
  const [notationType, setNotationType] = useState<NotationType>(NotationType.Staff);
  const [instrument, setInstrument] = useState<InstrumentType>(InstrumentType.GrandPiano);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentNoteIndex, setCurrentNoteIndex] = useState(-1);
  const [midiConnected, setMidiConnected] = useState(false);
  const [lastMidiNote, setLastMidiNote] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  
  // Library State
  const [showLibrary, setShowLibrary] = useState(false);
  const [savedScores, setSavedScores] = useState<Score[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const playbackRef = useRef<number | null>(null); // Interval ID

  // --- Effects ---

  // Load Library from LocalStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('maestro_library');
      if (stored) {
        setSavedScores(JSON.parse(stored));
      } else {
        // Init with demo if empty
        setSavedScores([DEMO_SCORE]);
      }
    } catch (e) {
      console.error("Failed to load library", e);
    }
  }, []);

  // Save Library to LocalStorage whenever it changes
  useEffect(() => {
    if (savedScores.length > 0) {
      localStorage.setItem('maestro_library', JSON.stringify(savedScores));
    }
  }, [savedScores]);

  // MIDI Setup
  useEffect(() => {
    // @ts-ignore
    if (navigator.requestMIDIAccess) {
      // @ts-ignore
      navigator.requestMIDIAccess().then(onMIDISuccess, onMIDIFailure);
    }
  }, []);

  const onMIDISuccess = (midiAccess: any) => {
    setMidiConnected(true);
    for (const input of midiAccess.inputs.values()) {
      input.onmidimessage = getMIDIMessage;
    }
  };

  const onMIDIFailure = () => {
    console.warn("Could not access your MIDI devices.");
    setMidiConnected(false);
  };

  const getMIDIMessage = (message: any) => {
    const command = message.data[0];
    const midiNote = message.data[1];
    const velocity = (message.data.length > 2) ? message.data[2] : 0;

    // Note On (144)
    if (command === 144 && velocity > 0) {
      const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
      const noteName = notes[midiNote % 12];
      const octave = Math.floor(midiNote / 12) - 1;
      const pitch = `${noteName}${octave}`;
      
      setLastMidiNote(pitch);
      audioService.playNote(pitch, 0.5, instrument);

      // Check for correctness in Play Mode
      if (mode === AppMode.Play && isPlaying && currentNoteIndex >= 0) {
        const targetNote = score.notes[currentNoteIndex];
        if (targetNote && targetNote.pitch === pitch) {
             // Correct note!
        }
      }
    }
  };

  // --- Logic ---

  const handlePlayPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
      setCurrentNoteIndex(-1);
      if (playbackRef.current) clearInterval(playbackRef.current);
    } else {
      setIsPlaying(true);
      setCurrentNoteIndex(0);
      playSequence(0);
    }
  };

  const playSequence = useCallback((startIndex: number) => {
    let index = startIndex;
    const playNext = () => {
      if (index >= score.notes.length) {
        setIsPlaying(false);
        setCurrentNoteIndex(-1);
        return;
      }

      const note = score.notes[index];
      setCurrentNoteIndex(index);
      
      if (!note.isRest) {
        audioService.playNote(note.pitch, note.duration * (60 / score.bpm), instrument);
      }

      const durationMs = note.duration * (60 / score.bpm) * 1000;
      index++;
      playbackRef.current = window.setTimeout(playNext, durationMs);
    };

    playNext();
  }, [score, instrument]);

  useEffect(() => {
    return () => {
      if (playbackRef.current) clearTimeout(playbackRef.current);
    };
  }, []);

  const handleTransposition = (semitones: number) => {
    const notesOrder = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    
    const newNotes = score.notes.map(note => {
      if (note.isRest) return note;
      const key = note.pitch.slice(0, -1);
      const octave = parseInt(note.pitch.slice(-1));
      
      let index = notesOrder.indexOf(key);
      let newIndex = index + semitones;
      let newOctave = octave;

      if (newIndex >= 12) {
        newIndex -= 12;
        newOctave += 1;
      } else if (newIndex < 0) {
        newIndex += 12;
        newOctave -= 1;
      }
      
      return { ...note, pitch: `${notesOrder[newIndex]}${newOctave}` };
    });

    setScore(prev => ({ ...prev, notes: newNotes }));
  };

  // --- Library Management ---

  const saveScoreToLibrary = (scoreToSave: Score, autoSave = false) => {
    const timestamp = Date.now();
    let updatedScore = { ...scoreToSave, lastModified: timestamp };
    
    // If it's a new score (or doesn't have an ID), give it one
    if (!updatedScore.id) {
      updatedScore.id = crypto.randomUUID();
    }

    setSavedScores(prev => {
      const existingIndex = prev.findIndex(s => s.id === updatedScore.id);
      if (existingIndex >= 0) {
        const newScores = [...prev];
        newScores[existingIndex] = updatedScore;
        return newScores;
      } else {
        return [updatedScore, ...prev];
      }
    });

    if (!autoSave) {
      // If manual save, also update current working state to include the ID
      setScore(updatedScore);
    }
    
    return updatedScore;
  };

  const deleteScoreFromLibrary = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this score?")) {
      setSavedScores(prev => prev.filter(s => s.id !== id));
    }
  };

  const loadScoreFromLibrary = (s: Score) => {
    setScore(s);
    setShowLibrary(false);
    setIsPlaying(false);
  };

  const createNewScore = () => {
    const newScore: Score = {
      id: crypto.randomUUID(),
      title: "Untitled Composition",
      bpm: 100,
      timeSignature: [4, 4],
      keySignature: "C",
      lastModified: Date.now(),
      notes: [
        { id: '1', pitch: 'C4', duration: 1, isRest: false },
        { id: '2', pitch: 'R', duration: 1, isRest: true },
        { id: '3', pitch: 'G4', duration: 1, isRest: false },
        { id: '4', pitch: 'R', duration: 1, isRest: true },
      ]
    };
    setScore(newScore);
    setShowLibrary(false);
  };

  // --- IO Handlers ---

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setAiError(null);
    try {
      const newScore = await geminiService.scanSheetMusic(file);
      // Give IDs if missing
      newScore.notes = newScore.notes.map((n, i) => ({...n, id: n.id || `gen-${i}`}));
      newScore.id = crypto.randomUUID();
      newScore.lastModified = Date.now();
      
      setScore(newScore);
      // Auto-save scanned result to library
      saveScoreToLibrary(newScore, true);
      
    } catch (err) {
      setAiError("Failed to scan sheet music. Please try a clearer image.");
    } finally {
      setLoading(false);
    }
  };

  const handleLocalScanSimulation = () => {
    setLoading(true);
    setTimeout(() => {
      const simScore = {
        ...DEMO_SCORE,
        id: crypto.randomUUID(),
        lastModified: Date.now(),
        title: "Locally Scanned Score (Simulated)",
        notes: DEMO_SCORE.notes.map(n => ({...n, pitch: n.pitch === 'C4' ? 'E4' : n.pitch}))
      };
      setScore(simScore);
      saveScoreToLibrary(simScore, true);
      setLoading(false);
    }, 1500);
  };

  const handleAiAccompaniment = async () => {
     setLoading(true);
     try {
         const accompaniment = await geminiService.generateAccompaniment(score.notes);
         const accNotes = accompaniment.map((n, i) => ({...n, id: `acc-${i}`, lyric: 'Acc.'}));
         setScore(prev => ({
             ...prev,
             notes: [...prev.notes, ...accNotes]
         }));
     } catch (err) {
         setAiError("Could not generate accompaniment.");
     } finally {
         setLoading(false);
     }
  };

  // --- Render ---

  return (
    <div className="min-h-screen bg-maestro-bg text-maestro-paper font-sans selection:bg-maestro-primary selection:text-white flex flex-col">
      
      {/* Header */}
      <header className="border-b border-white/10 p-4 bg-slate-900/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-maestro-primary to-maestro-accent rounded-xl flex items-center justify-center shadow-lg shadow-maestro-primary/20">
              <Music className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Gemini Maestro</h1>
              <p className="text-xs text-slate-400">AI-Powered Music Studio</p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-lg">
            <button 
              onClick={() => setMode(AppMode.Edit)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${mode === AppMode.Edit ? 'bg-maestro-primary text-white shadow' : 'text-slate-400 hover:text-white'}`}
            >
              Edit
            </button>
            <button 
              onClick={() => setMode(AppMode.Play)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${mode === AppMode.Play ? 'bg-maestro-primary text-white shadow' : 'text-slate-400 hover:text-white'}`}
            >
              Practice
            </button>
            <button 
              onClick={() => setMode(AppMode.Enjoy)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${mode === AppMode.Enjoy ? 'bg-maestro-primary text-white shadow' : 'text-slate-400 hover:text-white'}`}
            >
              Enjoy
            </button>
          </div>

          <div className="flex gap-2">
             <button 
                onClick={() => setShowLibrary(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 transition-colors"
             >
                <BookOpen size={16} />
                <span className="text-sm font-medium hidden sm:inline">My Scores</span>
             </button>

             <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border ${midiConnected ? 'border-green-500/30 bg-green-500/10 text-green-400' : 'border-slate-700 bg-slate-800 text-slate-500'}`}>
                <KeyboardIcon size={14} />
                <span className="text-xs font-medium hidden sm:inline">{midiConnected ? 'MIDI Active' : 'No MIDI'}</span>
             </div>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 lg:p-8 flex flex-col gap-6">
        
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-slate-800/50 rounded-2xl border border-white/5">
            <div className="flex items-center gap-4">
                <button 
                  onClick={handlePlayPause}
                  className="w-12 h-12 rounded-full bg-maestro-primary hover:bg-indigo-500 text-white flex items-center justify-center transition-transform hover:scale-105 active:scale-95 shadow-lg shadow-indigo-500/30"
                >
                    {isPlaying ? <Pause fill="currentColor" /> : <Play fill="currentColor" className="ml-1"/>}
                </button>
                
                <div className="flex flex-col">
                    <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Now Playing</span>
                    <input 
                      className="bg-transparent border-none p-0 text-lg font-bold text-white truncate max-w-[200px] focus:ring-0"
                      value={score.title}
                      onChange={(e) => setScore({...score, title: e.target.value})}
                    />
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                 <button
                    onClick={() => saveScoreToLibrary(score)}
                    className="p-2.5 text-slate-300 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 hover:text-maestro-primary transition-colors flex items-center gap-2"
                    title="Save to Library"
                 >
                    <Save size={18} />
                 </button>

                 {/* Instruments */}
                 <select 
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value as InstrumentType)}
                    className="bg-slate-900 border border-slate-700 text-slate-300 text-sm rounded-lg focus:ring-maestro-primary focus:border-maestro-primary block p-2.5"
                 >
                    <option value={InstrumentType.GrandPiano}>Grand Piano</option>
                    <option value={InstrumentType.Violin}>Violin</option>
                    <option value={InstrumentType.Flute}>Flute</option>
                    <option value={InstrumentType.SynthPad}>Synth Pad</option>
                 </select>

                 {/* Notation Toggle */}
                 <button 
                    onClick={() => setNotationType(n => n === NotationType.Staff ? NotationType.Jianpu : NotationType.Staff)}
                    className="p-2.5 text-slate-300 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2"
                 >
                    <Music2 size={18} />
                    <span className="text-sm">{notationType === NotationType.Staff ? 'Staff' : 'Numbered'}</span>
                 </button>

                 {/* Transpose */}
                 <div className="flex items-center bg-slate-900 rounded-lg border border-slate-700">
                    <button onClick={() => handleTransposition(-1)} className="p-2.5 hover:text-white text-slate-400 hover:bg-slate-800 rounded-l-lg"><ChevronDown size={18}/></button>
                    <span className="px-2 text-sm font-mono text-slate-300">Key</span>
                    <button onClick={() => handleTransposition(1)} className="p-2.5 hover:text-white text-slate-400 hover:bg-slate-800 rounded-r-lg"><ChevronUp size={18}/></button>
                 </div>
            </div>
        </div>

        {/* Score Area */}
        <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-maestro-primary to-maestro-accent rounded-xl opacity-20 group-hover:opacity-30 blur transition duration-500"></div>
            <div className="relative bg-white rounded-xl shadow-2xl overflow-hidden min-h-[300px] flex flex-col">
                <div className="p-4 border-b bg-gray-50 flex justify-between items-center">
                   <h2 className="text-gray-900 font-serif text-lg">Score Preview</h2>
                   {loading && <span className="text-maestro-primary text-sm animate-pulse">Processing...</span>}
                </div>
                
                {aiError && (
                    <div className="bg-red-50 text-red-600 p-4 text-sm text-center">
                        {aiError}
                    </div>
                )}
                
                <div className="flex-1 bg-white p-4">
                  <ScoreRenderer 
                    notes={score.notes} 
                    notationType={notationType} 
                    currentNoteIndex={currentNoteIndex}
                    isPlaying={isPlaying}
                  />
                </div>
            </div>
        </div>

        {/* AI & Tools Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Scanner */}
            <div className="bg-slate-800/50 p-6 rounded-2xl border border-white/5">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                    <Camera size={20} className="text-maestro-accent"/>
                    Scan Music
                </h3>
                <div className="grid grid-cols-2 gap-4">
                    <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-600 rounded-xl hover:border-maestro-primary hover:bg-slate-800/80 transition-all group"
                    >
                        <Upload className="mb-2 text-slate-400 group-hover:text-maestro-primary" />
                        <span className="text-sm font-medium text-slate-300">AI Scan (Gemini)</span>
                        <span className="text-xs text-slate-500 mt-1">Upload Image</span>
                    </button>
                    <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                    />

                    <button 
                        onClick={handleLocalScanSimulation}
                        className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-600 rounded-xl hover:border-emerald-500 hover:bg-slate-800/80 transition-all group"
                    >
                        <Settings className="mb-2 text-slate-400 group-hover:text-emerald-500" />
                        <span className="text-sm font-medium text-slate-300">Local Scan</span>
                        <span className="text-xs text-slate-500 mt-1">Fast / Offline</span>
                    </button>
                </div>
            </div>

            {/* AI Assistant */}
            <div className="bg-slate-800/50 p-6 rounded-2xl border border-white/5">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                    <Wand2 size={20} className="text-maestro-primary"/>
                    AI Composer
                </h3>
                <div className="space-y-4">
                    <p className="text-sm text-slate-400">
                        Use Gemini to generate backing tracks, fix rhythms, or suggest lyrics for your melody.
                    </p>
                    <button 
                        onClick={handleAiAccompaniment}
                        disabled={loading}
                        className="w-full py-3 bg-gradient-to-r from-maestro-primary to-indigo-600 hover:from-indigo-500 hover:to-indigo-700 rounded-lg font-medium shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? 'Thinking...' : 'Generate Accompaniment'}
                    </button>
                </div>
            </div>

        </div>

        {/* MIDI Feedback (Visible only when playing) */}
        {mode === AppMode.Play && midiConnected && (
            <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 backdrop-blur border border-slate-700 px-6 py-4 rounded-full shadow-2xl flex items-center gap-8 animate-in fade-in slide-in-from-bottom-4">
                <div className="text-center">
                    <div className="text-xs text-slate-400 uppercase tracking-widest">Last Note</div>
                    <div className="text-2xl font-bold text-white font-mono">{lastMidiNote || '-'}</div>
                </div>
                <div className="h-8 w-px bg-slate-700"></div>
                <div className="text-center">
                     <div className="text-xs text-slate-400 uppercase tracking-widest">Target</div>
                     <div className="text-2xl font-bold text-maestro-primary font-mono">
                        {currentNoteIndex >= 0 ? score.notes[currentNoteIndex].pitch : '-'}
                     </div>
                </div>
            </div>
        )}

        {/* Library Modal */}
        {showLibrary && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <BookOpen className="text-maestro-primary" />
                  <h2 className="text-xl font-bold text-white">My Library</h2>
                </div>
                <button 
                  onClick={() => setShowLibrary(false)}
                  className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <button 
                  onClick={createNewScore}
                  className="w-full p-4 border-2 border-dashed border-slate-700 rounded-xl flex items-center justify-center gap-2 text-slate-400 hover:text-maestro-primary hover:border-maestro-primary hover:bg-slate-800/50 transition-all"
                >
                  <Plus size={20} />
                  <span>Create New Score</span>
                </button>

                {savedScores.length === 0 ? (
                   <div className="text-center text-slate-500 py-8">
                     No saved scores yet. Start by scanning or creating one!
                   </div>
                ) : (
                  savedScores.map((s) => (
                    <div 
                      key={s.id} 
                      onClick={() => loadScoreFromLibrary(s)}
                      className="group flex items-center justify-between p-4 bg-slate-800 rounded-xl border border-slate-700 hover:border-maestro-primary hover:shadow-lg hover:shadow-maestro-primary/10 transition-all cursor-pointer"
                    >
                      <div className="flex-1">
                        <h3 className="font-semibold text-white group-hover:text-maestro-primary transition-colors">{s.title || "Untitled Score"}</h3>
                        <div className="text-sm text-slate-500 mt-1 flex gap-3">
                          <span>{s.lastModified ? new Date(s.lastModified).toLocaleDateString() : 'Unknown Date'}</span>
                          <span>•</span>
                          <span>{s.notes.length} Notes</span>
                          <span>•</span>
                          <span>{s.bpm} BPM</span>
                        </div>
                      </div>
                      <button 
                        onClick={(e) => deleteScoreFromLibrary(s.id || '', e)}
                        className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                        title="Delete Score"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

      </main>

    </div>
  );
}
