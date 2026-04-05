import { useState, useEffect, useRef, useCallback } from 'react';

interface Task {
  id?: string;
  _id?: string;
  title: string;
  description?: string;
  due_date?: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'completed';
}

const getTaskId = (task: Task) => task._id ?? task.id ?? '';

interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  rotation: number;
  rotationSpeed: number;
  shape: 'rect' | 'circle' | 'star';
}

const API_BASE = 'http://127.0.0.1:8000/api';

const PRIORITY = {
  low:    { label: 'Low',    color: '#4ade80', bg: 'rgba(74,222,128,0.13)',  dot: '#4ade80' },
  medium: { label: 'Medium', color: '#f59e0b', bg: 'rgba(245,158,11,0.13)',  dot: '#f59e0b' },
  high:   { label: 'High',   color: '#f87171', bg: 'rgba(248,113,113,0.13)', dot: '#f87171' },
};

const CONFETTI_COLORS = [
  '#7c6af7','#a78bfa','#22c55e','#4ade80',
  '#f59e0b','#facc15','#f87171','#fb923c',
  '#38bdf8','#e879f9','#fff','#fde68a',
];

/* ── Confetti canvas component ── */
function Confetti({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const raf       = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx    = canvas.getContext('2d')!;
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;

    // Spawn 160 particles from top-centre
    const cx = canvas.width / 2;
    for (let i = 0; i < 160; i++) {
      const angle = (Math.random() * Math.PI * 2);
      const speed = 4 + Math.random() * 10;
      particles.current.push({
        id: i,
        x: cx + (Math.random() - 0.5) * 120,
        y: canvas.height * 0.35,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 6,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        size: 6 + Math.random() * 8,
        life: 1,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 12,
        shape: (['rect','circle','star'] as const)[Math.floor(Math.random()*3)],
      });
    }

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;

      particles.current.forEach(p => {
        p.vy   += 0.28;          // gravity
        p.vx   *= 0.99;          // air drag
        p.x    += p.vx;
        p.y    += p.vy;
        p.life -= 0.013;
        p.rotation += p.rotationSpeed;

        if (p.life <= 0 || p.y > canvas.height + 20) return;
        alive = true;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'star') {
          ctx.beginPath();
          for (let s = 0; s < 5; s++) {
            const a = (s * 4 * Math.PI) / 5 - Math.PI / 2;
            const r = s === 0 ? p.size / 2 : p.size / 4;
            ctx[s === 0 ? 'moveTo' : 'lineTo'](Math.cos(a)*r, Math.sin(a)*r);
            const a2 = a + (2*Math.PI)/10;
            ctx.lineTo(Math.cos(a2)*(p.size/4), Math.sin(a2)*(p.size/4));
          }
          ctx.closePath(); ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        ctx.restore();
      });

      if (alive) {
        raf.current = requestAnimationFrame(draw);
      } else {
        onDone();
      }
    };

    raf.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf.current);
  }, [onDone]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed', inset: 0,
        pointerEvents: 'none', zIndex: 9999,
      }}
    />
  );
}

/* ── Main App ── */
export default function App() {
  const [tasks, setTasks]             = useState<Task[]>([]);
  const [newTask, setNewTask]         = useState({
    title: '', description: '', due_date: '',
    priority: 'medium' as Task['priority'],
    status:   'pending'  as Task['status'],
  });
  const [loading, setLoading]         = useState(false);
  const [fetching, setFetching]       = useState(true);
  const [message, setMessage]         = useState('');
  const [msgType, setMsgType]         = useState<'success'|'error'>('success');
  const [filter, setFilter]           = useState<'all'|'pending'|'completed'>('all');
  const [deletingId, setDeletingId]   = useState<string|null>(null);
  const [completingId, setCompletingId] = useState<string|null>(null);
  const [dark, setDark]               = useState(true);
  const [showConfetti, setShowConfetti] = useState(false);
  const [justCompletedId, setJustCompletedId] = useState<string|null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const toast = (msg: string, type: 'success'|'error') => {
    setMessage(msg); setMsgType(type);
    setTimeout(() => setMessage(''), 3500);
  };

  const fetchTasks = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/tasks`);
      if (!r.ok) throw new Error();
      setTasks(await r.json());
    } catch {
      toast('Cannot connect to backend. Is Laravel running?', 'error');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  /* ── Add task ── */
  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(newTask),
      });
      if (!r.ok) throw new Error();
      toast('Task created!', 'success');
      setNewTask({ title:'', description:'', due_date:'', priority:'medium', status:'pending' });
      titleRef.current?.focus();
      fetchTasks();
    } catch { toast('Could not connect to server', 'error'); }
    setLoading(false);
  };

  /* ── Delete task ── */
  const deleteTask = async (id: string) => {
    setDeletingId(id);
    try {
      const r = await fetch(`${API_BASE}/tasks/${id}`, {
        method: 'DELETE',
        headers: { 'Accept': 'application/json' },
      });
      if (!r.ok) throw new Error();
      // remove from local state instantly
      setTasks(prev => prev.filter(t => getTaskId(t) !== id));
      toast('Task removed', 'success');
    } catch { toast('Failed to delete task', 'error'); }
    setDeletingId(null);
  };

  /* ── Toggle complete ── */
  const toggleComplete = async (task: Task) => {
    const id = getTaskId(task);
    if (!id || completingId) return;
    setCompletingId(id);

    const newStatus: Task['status'] = task.status === 'completed' ? 'pending' : 'completed';

    // Optimistic update — instant UI flip
    setTasks(prev => prev.map(t =>
      getTaskId(t) === id ? { ...t, status: newStatus } : t
    ));

    // Show confetti only when marking COMPLETE
    if (newStatus === 'completed') {
      setJustCompletedId(id);
      setShowConfetti(true);
    }

    try {
      const r = await fetch(`${API_BASE}/tasks/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          title:       task.title,
          description: task.description ?? '',
          due_date:    task.due_date    ?? '',
          priority:    task.priority,
          status:      newStatus,
        }),
      });

      if (!r.ok) {
        // Revert on API failure
        setTasks(prev => prev.map(t =>
          getTaskId(t) === id ? { ...t, status: task.status } : t
        ));
        setShowConfetti(false);
        const body = await r.json().catch(() => ({}));
        console.error('Update failed:', body);
        toast('Failed to update task — check Laravel logs', 'error');
      } else {
        if (newStatus === 'completed') toast('Task completed! 🎉', 'success');
        else toast('Task marked as pending', 'success');
      }
    } catch {
      setTasks(prev => prev.map(t =>
        getTaskId(t) === id ? { ...t, status: task.status } : t
      ));
      setShowConfetti(false);
      toast('Network error — is Laravel running?', 'error');
    }

    setCompletingId(null);
    setJustCompletedId(null);
  };

  const filteredTasks = tasks.filter(t => filter === 'all' || t.status === filter);
  const counts = {
    all:       tasks.length,
    pending:   tasks.filter(t => t.status === 'pending').length,
    completed: tasks.filter(t => t.status === 'completed').length,
  };
  const completionPct = tasks.length
    ? Math.round((counts.completed / tasks.length) * 100) : 0;

  const fmtDate = (s?: string) => {
    if (!s) return '';
    const d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
  };
  const isOverdue = (s?: string, status?: string) =>
    !!s && status !== 'completed' && new Date(s) < new Date();

  /* ── Theme vars ── */
  const themeVars = dark ? {
    '--bg':      '#0a0a0f', '--surface': '#111118', '--surface2': '#18181f',
    '--border':  'rgba(255,255,255,0.07)', '--border2': 'rgba(255,255,255,0.13)',
    '--text':    '#f0f0f5', '--muted': '#6b6b80',
    '--shadow':  '0 2px 24px rgba(0,0,0,0.55)',
    '--inp-bg':  '#18181f',
  } : {
    '--bg':      '#f0f0f8', '--surface': '#ffffff', '--surface2': '#eaeaf4',
    '--border':  'rgba(0,0,0,0.08)', '--border2': 'rgba(0,0,0,0.14)',
    '--text':    '#0f0f1a', '--muted': '#7878a0',
    '--shadow':  '0 2px 20px rgba(0,0,0,0.07)',
    '--inp-bg':  '#eaeaf4',
  };

  return (
    <>
      {/* ── Confetti ── */}
      {showConfetti && <Confetti onDone={() => setShowConfetti(false)} />}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        :root {
          --accent:    #7c6af7;
          --accent2:   #a78bfa;
          --green:     #22c55e;
          --green-bg:  rgba(34,197,94,0.13);
          --amber:     #f59e0b;
          --amber-bg:  rgba(245,158,11,0.13);
          --red:       #f87171;
          --fh: 'Syne', sans-serif;
          --fb: 'DM Sans', sans-serif;
          --r:  18px;
          --rs: 11px;
          --rx: 7px;
          --ease: cubic-bezier(.4,0,.2,1);
          --t: 0.22s;
        }

        html { background: var(--bg); }
        body {
          font-family: var(--fb);
          background: var(--bg);
          color: var(--text);
          min-height: 100vh;
          line-height: 1.6;
          transition: background var(--t) var(--ease), color var(--t) var(--ease);
        }

        /* ── Topbar ── */
        .topbar {
          position: fixed; top:0; left:0; right:0; height:58px;
          display:flex; align-items:center; justify-content:flex-end;
          padding:0 24px;
          background: var(--bg);
          border-bottom: 1px solid var(--border);
          z-index:200;
          backdrop-filter:blur(14px);
          transition: background var(--t) var(--ease), border-color var(--t) var(--ease);
        }

        .theme-btn {
          width:40px; height:40px; border-radius:50%;
          border:1.5px solid var(--border2);
          background:var(--surface);
          color:var(--text); cursor:pointer;
          display:flex; align-items:center; justify-content:center;
          font-size:17px;
          transition: transform var(--t) var(--ease), box-shadow 0.2s,
                      background var(--t) var(--ease), border-color var(--t) var(--ease);
          box-shadow:0 1px 6px rgba(0,0,0,0.1);
        }
        .theme-btn:hover {
          transform:rotate(20deg) scale(1.12);
          box-shadow:0 0 0 3px rgba(124,106,247,0.22);
          border-color:var(--accent);
        }

        /* ── Layout ── */
        .app { max-width:740px; margin:0 auto; padding:90px 20px 80px; }

        /* ── Header ── */
        .header { text-align:center; margin-bottom:36px; }
        .logo-wrap { display:inline-flex; align-items:center; gap:12px; margin-bottom:6px; }
        .logo-icon {
          width:46px; height:46px;
          background:linear-gradient(135deg,var(--accent),var(--accent2));
          border-radius:13px;
          display:flex; align-items:center; justify-content:center;
          font-size:22px;
          box-shadow:0 0 28px rgba(124,106,247,0.4);
          animation: logoPop 0.6s var(--ease) both;
        }
        @keyframes logoPop {
          from { transform:scale(0.6) rotate(-10deg); opacity:0; }
          to   { transform:scale(1) rotate(0deg); opacity:1; }
        }
        h1 {
          font-family:var(--fh);
          font-size:clamp(2rem,5vw,2.7rem);
          font-weight:800; letter-spacing:-0.03em;
          background:linear-gradient(135deg,var(--text) 30%,var(--accent2));
          -webkit-background-clip:text; -webkit-text-fill-color:transparent;
          background-clip:text;
          animation: fadeSlide 0.5s 0.1s var(--ease) both;
        }
        .subtitle {
          color:var(--muted); font-size:0.9rem; font-weight:300;
          letter-spacing:0.025em;
          animation: fadeSlide 0.5s 0.2s var(--ease) both;
        }
        @keyframes fadeSlide {
          from { opacity:0; transform:translateY(10px); }
          to   { opacity:1; transform:translateY(0); }
        }

        /* ── Progress bar ── */
        .progress-wrap {
          margin-bottom:20px;
          animation: fadeSlide 0.5s 0.25s var(--ease) both;
        }
        .progress-label {
          display:flex; justify-content:space-between; align-items:center;
          font-size:0.75rem; color:var(--muted); margin-bottom:6px; font-weight:500;
        }
        .progress-pct {
          font-family:var(--fh); font-size:0.8rem;
          color:var(--accent2); font-weight:700;
        }
        .progress-track {
          height:5px; border-radius:100px;
          background:var(--border2); overflow:hidden;
        }
        .progress-fill {
          height:100%; border-radius:100px;
          background:linear-gradient(90deg,var(--accent),var(--accent2));
          transition:width 0.6s var(--ease);
          box-shadow:0 0 10px rgba(124,106,247,0.4);
        }

        /* ── Stats bar ── */
        .stats {
          display:flex; gap:1px;
          background:var(--border);
          border-radius:var(--r); overflow:hidden;
          margin-bottom:22px; border:1px solid var(--border);
          animation: fadeSlide 0.5s 0.3s var(--ease) both;
        }
        .stat {
          flex:1; padding:17px 12px;
          background:var(--surface); text-align:center;
          cursor:pointer; position:relative; user-select:none;
          transition:background var(--t) var(--ease);
        }
        .stat:hover { background:var(--surface2); }
        .stat.active { background:var(--surface2); }
        .stat.active::after {
          content:''; position:absolute; bottom:0; left:50%;
          transform:translateX(-50%);
          width:28px; height:2.5px;
          background:var(--accent);
          border-radius:2px 2px 0 0;
        }
        .stat-num { font-family:var(--fh); font-size:1.5rem; font-weight:700; line-height:1; margin-bottom:4px; }
        .stat-num.all       { color:var(--text); }
        .stat-num.pending   { color:var(--amber); }
        .stat-num.completed { color:var(--green); }
        .stat-label { font-size:0.67rem; text-transform:uppercase; letter-spacing:0.1em; color:var(--muted); font-weight:500; }

        /* ── Card ── */
        .card {
          background:var(--surface);
          border:1px solid var(--border);
          border-radius:var(--r);
          padding:24px; margin-bottom:18px;
          box-shadow:var(--shadow);
          transition:background var(--t) var(--ease), border-color var(--t) var(--ease),
                     box-shadow var(--t) var(--ease);
          animation: fadeSlide 0.5s 0.35s var(--ease) both;
        }
        .card-title {
          font-family:var(--fh); font-size:0.93rem; font-weight:700;
          letter-spacing:0.01em; margin-bottom:16px;
          display:flex; align-items:center; gap:8px; color:var(--text);
        }
        .card-title-dot { width:7px; height:7px; border-radius:50%; background:var(--accent); }

        /* ── Form ── */
        .form-group { margin-bottom:11px; }
        .input, .textarea, .select {
          width:100%; background:var(--inp-bg);
          border:1.5px solid var(--border2);
          border-radius:var(--rs); padding:12px 14px;
          color:var(--text); font-family:var(--fb); font-size:0.93rem;
          outline:none; appearance:none;
          transition: border-color var(--t), box-shadow var(--t),
                      background var(--t) var(--ease), color var(--t) var(--ease);
        }
        .input::placeholder, .textarea::placeholder { color:var(--muted); }
        .input:focus, .textarea:focus, .select:focus {
          border-color:var(--accent);
          box-shadow:0 0 0 3px rgba(124,106,247,0.15);
        }
        .input[type="date"]::-webkit-calendar-picker-indicator { filter:invert(0.5); cursor:pointer; }
        .textarea { height:80px; resize:vertical; }
        .form-row { display:grid; grid-template-columns:1fr 1fr; gap:11px; }
        .select {
          background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%238080a0' d='M6 8L1 3h10z'/%3E%3C/svg%3E");
          background-repeat:no-repeat; background-position:right 12px center;
          padding-right:32px; cursor:pointer;
        }
        .priority-wrapper { position:relative; }
        .priority-dot {
          position:absolute; left:12px; top:50%; transform:translateY(-50%);
          width:8px; height:8px; border-radius:50%;
          pointer-events:none; transition:background 0.2s;
        }
        .priority-wrapper .select { padding-left:28px; }

        /* ── Submit button ── */
        .btn-submit {
          width:100%; padding:13px;
          background:linear-gradient(135deg,var(--accent),var(--accent2));
          color:#fff; font-family:var(--fh);
          font-size:0.91rem; font-weight:700; letter-spacing:0.05em;
          border:none; border-radius:var(--rs); cursor:pointer; margin-top:4px;
          transition:opacity 0.2s, transform 0.15s, box-shadow 0.2s;
          box-shadow:0 4px 18px rgba(124,106,247,0.32);
          position:relative; overflow:hidden;
        }
        .btn-submit::after {
          content:''; position:absolute; inset:0;
          background:linear-gradient(135deg,transparent 40%,rgba(255,255,255,0.15));
          opacity:0; transition:opacity 0.2s;
        }
        .btn-submit:hover:not(:disabled)::after { opacity:1; }
        .btn-submit:hover:not(:disabled) { opacity:0.92; transform:translateY(-1px); box-shadow:0 8px 26px rgba(124,106,247,0.42); }
        .btn-submit:active:not(:disabled) { transform:translateY(0); }
        .btn-submit:disabled { opacity:0.42; cursor:not-allowed; }

        /* ── Toast ── */
        .toast {
          display:flex; align-items:center; gap:9px;
          padding:11px 14px; border-radius:var(--rs);
          font-size:0.845rem; margin-top:12px; border:1px solid;
          animation:toastIn 0.28s var(--ease);
        }
        .toast.success { background:rgba(34,197,94,0.09); border-color:rgba(34,197,94,0.25); color:var(--green); }
        .toast.error   { background:rgba(248,113,113,0.09); border-color:rgba(248,113,113,0.25); color:var(--red); }
        @keyframes toastIn {
          from { opacity:0; transform:translateY(-6px) scale(0.97); }
          to   { opacity:1; transform:translateY(0) scale(1); }
        }

        /* ── Task list header ── */
        .tasks-header {
          display:flex; align-items:center;
          justify-content:space-between; margin-bottom:14px;
        }
        .count-pill {
          font-size:0.7rem; color:var(--muted);
          background:var(--surface2); border:1px solid var(--border2);
          padding:3px 10px; border-radius:100px; font-weight:500;
        }

        .divider { height:1px; background:var(--border); margin:0 0 16px; }

        /* Skeleton */
        .skeleton {
          height:90px;
          background:linear-gradient(90deg,var(--surface2) 25%,var(--border2) 50%,var(--surface2) 75%);
          background-size:200% 100%;
          border-radius:var(--rs); margin-bottom:10px;
          animation:shimmer 1.4s infinite;
          border:1px solid var(--border);
        }
        @keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

        /* Empty */
        .empty-state { text-align:center; padding:46px 20px; color:var(--muted); }
        .empty-icon  { font-size:2.4rem; margin-bottom:10px; opacity:0.4; }
        .empty-text  { font-size:0.88rem; font-weight:300; }

        /* ── Task item ── */
        .task-item {
          background:var(--surface2);
          border:1.5px solid var(--border);
          border-radius:var(--rs);
          padding:15px 15px 13px;
          margin-bottom:10px;
          display:flex; align-items:flex-start; gap:12px;
          transition:border-color var(--t) var(--ease),
                     background var(--t) var(--ease),
                     box-shadow 0.2s, opacity 0.35s, transform 0.35s;
          animation:itemIn 0.3s var(--ease) both;
        }
        @keyframes itemIn {
          from { opacity:0; transform:translateY(10px) scale(0.98); }
          to   { opacity:1; transform:translateY(0) scale(1); }
        }
        .task-item:hover { border-color:var(--border2); box-shadow:0 3px 16px rgba(0,0,0,0.07); }
        .task-item.completed-task { opacity:0.5; }
        .task-item.completing {
          border-color:var(--accent) !important;
          box-shadow:0 0 0 3px rgba(124,106,247,0.15) !important;
          transform:scale(1.01);
        }
        .task-item.completed-task .task-title {
          text-decoration:line-through; color:var(--muted);
        }

        /* ── Complete button (the main feature) ── */
        .complete-btn {
          display:inline-flex; align-items:center; gap:7px;
          padding:0 14px; height:32px;
          border-radius:100px;
          font-family:var(--fb); font-size:0.75rem; font-weight:600;
          letter-spacing:0.04em;
          cursor:pointer; border:1.5px solid;
          transition:all 0.22s var(--ease);
          white-space:nowrap; flex-shrink:0;
          position:relative; overflow:hidden;
        }
        /* Pending state — click to complete */
        .complete-btn.pending-btn {
          background:transparent;
          border-color:rgba(34,197,94,0.4);
          color:var(--green);
        }
        .complete-btn.pending-btn:hover {
          background:var(--green-bg);
          border-color:var(--green);
          transform:translateY(-1px);
          box-shadow:0 4px 14px rgba(34,197,94,0.22);
        }
        /* Completed state — click to undo */
        .complete-btn.done-btn {
          background:var(--green-bg);
          border-color:rgba(34,197,94,0.35);
          color:var(--green);
        }
        .complete-btn.done-btn:hover {
          background:rgba(248,113,113,0.1);
          border-color:rgba(248,113,113,0.4);
          color:var(--red);
        }
        .complete-btn.done-btn:hover .btn-label-normal { display:none; }
        .complete-btn.done-btn:hover .btn-label-hover  { display:inline; }
        .complete-btn.done-btn .btn-label-hover        { display:none; }
        .complete-btn:disabled {
          opacity:0.5; cursor:not-allowed; transform:none !important;
        }
        /* Ripple on click */
        .complete-btn::after {
          content:''; position:absolute; inset:0;
          background:rgba(255,255,255,0.18);
          opacity:0; border-radius:inherit;
          transform:scale(0); transition:transform 0.35s, opacity 0.35s;
        }
        .complete-btn:active:not(:disabled)::after {
          transform:scale(1); opacity:1;
          transition:none;
        }

        /* btn icon */
        .btn-icon { font-size:14px; line-height:1; }

        /* Task body */
        .task-body { flex:1; min-width:0; }
        .task-title {
          font-family:var(--fh); font-size:0.935rem; font-weight:600;
          margin-bottom:3px; letter-spacing:-0.01em;
          white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
          color:var(--text);
          transition:color var(--t) var(--ease), text-decoration 0.2s;
        }
        .task-desc {
          font-size:0.815rem; color:var(--muted); font-weight:300;
          margin-bottom:9px;
          white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
        }

        /* Meta row */
        .task-meta { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }

        /* Priority badge */
        .badge {
          display:inline-flex; align-items:center; gap:5px;
          padding:3px 8px; border-radius:100px;
          font-size:0.68rem; font-weight:600; letter-spacing:0.03em;
        }
        .badge-dot { width:5px; height:5px; border-radius:50%; }

        /* Status badge */
        .status-badge {
          display:inline-flex; align-items:center; gap:5px;
          padding:3px 9px; border-radius:100px;
          font-size:0.68rem; font-weight:700;
          letter-spacing:0.06em; text-transform:uppercase;
          border:1px solid transparent;
          transition:all 0.25s var(--ease);
        }
        .status-badge.pending   { background:var(--amber-bg); color:var(--amber); border-color:rgba(245,158,11,0.3); }
        .status-badge.completed { background:var(--green-bg);  color:var(--green);  border-color:rgba(34,197,94,0.32); }
        .status-pulse { width:6px; height:6px; border-radius:50%; flex-shrink:0; }
        .status-badge.pending   .status-pulse { background:var(--amber); animation:pulse 1.7s ease-in-out infinite; }
        .status-badge.completed .status-pulse { background:var(--green); }
        @keyframes pulse {
          0%,100% { opacity:1; transform:scale(1); }
          50%      { opacity:0.35; transform:scale(0.6); }
        }

        /* Date badge */
        .date-badge { font-size:0.68rem; color:var(--muted); display:flex; align-items:center; gap:4px; }
        .date-badge.overdue { color:var(--red); }

        /* Task right col */
        .task-right {
          display:flex; flex-direction:column;
          align-items:flex-end; gap:8px; flex-shrink:0;
        }

        /* Delete button */
        .btn-delete {
          width:28px; height:28px; border:none;
          background:transparent; color:var(--muted);
          cursor:pointer; border-radius:var(--rx);
          display:flex; align-items:center; justify-content:center;
          font-size:18px; line-height:1;
          transition:background 0.18s, color 0.18s;
        }
        .btn-delete:hover { background:rgba(248,113,113,0.12); color:var(--red); }
        .btn-delete:disabled { opacity:0.28; cursor:not-allowed; }

        ::-webkit-scrollbar { width:5px; }
        ::-webkit-scrollbar-track { background:transparent; }
        ::-webkit-scrollbar-thumb { background:var(--surface2); border-radius:3px; }

        @media (max-width:520px) {
          .app { padding:78px 14px 60px; }
          .form-row { grid-template-columns:1fr; }
          .topbar { padding:0 16px; }
          .task-right { flex-direction:row; align-items:center; }
          .complete-btn { padding:0 10px; font-size:0.7rem; }
        }
      `}</style>

      <div style={themeVars as React.CSSProperties}>

        {/* ── Topbar ── */}
        <div className="topbar">
          <button
            className="theme-btn"
            onClick={() => setDark(d => !d)}
            title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle theme"
          >
            {dark ? '☀️' : '🌙'}
          </button>
        </div>

        <div className="app">

          {/* Header */}
          <div className="header">
            <div className="logo-wrap">
              <div className="logo-icon">✦</div>
              <h1>TaskFlow</h1>
            </div>
            <p className="subtitle">Stay focused. Ship faster.</p>
          </div>

          {/* Progress bar */}
          {tasks.length > 0 && (
            <div className="progress-wrap">
              <div className="progress-label">
                <span>Overall Progress</span>
                <span className="progress-pct">{completionPct}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${completionPct}%` }} />
              </div>
            </div>
          )}

          {/* Stats / filter tabs */}
          <div className="stats">
            {(['all', 'pending', 'completed'] as const).map(f => (
              <div
                key={f}
                className={`stat${filter === f ? ' active' : ''}`}
                onClick={() => setFilter(f)}
              >
                <div className={`stat-num ${f}`}>{counts[f]}</div>
                <div className="stat-label">{f === 'all' ? 'Total' : f}</div>
              </div>
            ))}
          </div>

          {/* Create task card */}
          <div className="card">
            <div className="card-title">
              <span className="card-title-dot" />
              New Task
            </div>
            <form onSubmit={addTask}>
              <div className="form-group">
                <input
                  ref={titleRef}
                  type="text"
                  className="input"
                  placeholder="What needs to be done?"
                  value={newTask.title}
                  onChange={e => setNewTask({ ...newTask, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <textarea
                  className="textarea"
                  placeholder="Add a description (optional)"
                  value={newTask.description}
                  onChange={e => setNewTask({ ...newTask, description: e.target.value })}
                />
              </div>
              <div className="form-row form-group">
                <input
                  type="date"
                  title="Due Date"
                  className="input"
                  value={newTask.due_date}
                  onChange={e => setNewTask({ ...newTask, due_date: e.target.value })}
                />
                <div className="priority-wrapper">
                  <div className="priority-dot" style={{ background: PRIORITY[newTask.priority].dot }} />
                  <select
                    className="select"
                    title="Priority"
                    value={newTask.priority}
                    onChange={e => setNewTask({ ...newTask, priority: e.target.value as Task['priority'] })}
                  >
                    <option value="low">Low Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="high">High Priority</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="btn-submit" disabled={loading}>
                {loading ? 'Creating…' : '+ Create Task'}
              </button>
            </form>

            {message && (
              <div className={`toast ${msgType}`}>
                {msgType === 'success' ? '✓' : '✕'} {message}
              </div>
            )}
          </div>

          {/* Task list card */}
          <div className="card">
            <div className="tasks-header">
              <div className="card-title" style={{ marginBottom: 0 }}>
                <span
                  className="card-title-dot"
                  style={{
                    background: filter === 'completed' ? 'var(--green)'
                              : filter === 'pending'   ? 'var(--amber)'
                              : 'var(--accent)',
                  }}
                />
                {filter === 'all' ? 'All Tasks' : filter === 'pending' ? 'Pending' : 'Completed'}
              </div>
              <span className="count-pill">
                {filteredTasks.length} task{filteredTasks.length !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="divider" />

            {fetching ? (
              <>
                <div className="skeleton" />
                <div className="skeleton" style={{ opacity: 0.6 }} />
                <div className="skeleton" style={{ opacity: 0.35 }} />
              </>
            ) : filteredTasks.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">
                  {filter === 'completed' ? '🎉' : filter === 'pending' ? '⏳' : '✦'}
                </div>
                <p className="empty-text">
                  {filter === 'completed'
                    ? 'No completed tasks yet'
                    : filter === 'pending'
                    ? "No pending tasks — you're all caught up!"
                    : 'No tasks yet. Create one above.'}
                </p>
              </div>
            ) : (
              filteredTasks.map((task, i) => {
                const pc       = PRIORITY[task.priority] ?? PRIORITY.medium;
                const done     = task.status === 'completed';
                const id       = getTaskId(task);
                const busy     = completingId === id;
                const overdue  = isOverdue(task.due_date, task.status);

                return (
                  <div
                    key={id || i}
                    className={[
                      'task-item',
                      done ? 'completed-task' : '',
                      justCompletedId === id ? 'completing' : '',
                    ].join(' ')}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    {/* Left: task info */}
                    <div className="task-body">
                      <div className="task-title">{task.title}</div>
                      {task.description && (
                        <div className="task-desc">{task.description}</div>
                      )}
                      <div className="task-meta">
                        {/* Priority */}
                        <span className="badge" style={{ background: pc.bg, color: pc.color }}>
                          <span className="badge-dot" style={{ background: pc.dot }} />
                          {pc.label}
                        </span>

                        {/* Status badge */}
                        <span className={`status-badge ${task.status}`}>
                          <span className="status-pulse" />
                          {done ? 'Completed' : 'Pending'}
                        </span>

                        {/* Due date */}
                        {task.due_date && (
                          <span className={`date-badge${overdue ? ' overdue' : ''}`}>
                            {overdue ? '⚠' : '📅'} {fmtDate(task.due_date)}
                            {overdue && ' · Overdue'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: complete button + delete */}
                    <div className="task-right">
                      {/* ── COMPLETE BUTTON ── */}
                      <button
                        className={`complete-btn ${done ? 'done-btn' : 'pending-btn'}`}
                        onClick={() => toggleComplete(task)}
                        disabled={busy}
                        title={done ? 'Click to mark as pending' : 'Click to mark as complete'}
                      >
                        {busy ? (
                          <>
                            <span className="btn-icon" style={{ animation:'spin 0.6s linear infinite', display:'inline-block' }}>⟳</span>
                            <span>Saving…</span>
                          </>
                        ) : done ? (
                          <>
                            <span className="btn-icon">✓</span>
                            <span className="btn-label-normal">Completed</span>
                            <span className="btn-label-hover">Undo</span>
                          </>
                        ) : (
                          <>
                            <span className="btn-icon">○</span>
                            <span>Mark Complete</span>
                          </>
                        )}
                      </button>

                      {/* Delete */}
                      <button
                        className="btn-delete"
                        onClick={() => {
                          const id = getTaskId(task);
                          if (id) deleteTask(id);
                        }}
                        disabled={deletingId === getTaskId(task)}
                        title="Delete task"
                      >
                        {deletingId === getTaskId(task) ? '…' : '×'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </>
  );
}