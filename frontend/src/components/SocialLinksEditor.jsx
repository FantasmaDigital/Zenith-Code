import React, { useState } from 'react';
import { Plus, X, Camera, Music2, Play, Link2, AtSign } from 'lucide-react';

const NETWORKS = [
  { id: 'facebook', name: 'Facebook', domains: ['facebook.com', 'fb.com', 'fb.watch', 'fb.me'], bg: '#1877F2', mark: 'f' },
  { id: 'instagram', name: 'Instagram', domains: ['instagram.com', 'instagr.am'], bg: 'linear-gradient(45deg,#F58529,#DD2A7B,#8134AF,#515BD4)', Icon: Camera },
  { id: 'tiktok', name: 'TikTok', domains: ['tiktok.com'], bg: '#000000', Icon: Music2, border: true },
  { id: 'youtube', name: 'YouTube', domains: ['youtube.com', 'youtu.be'], bg: '#FF0000', Icon: Play },
  { id: 'x', name: 'X (Twitter)', domains: ['x.com', 'twitter.com'], bg: '#000000', mark: '𝕏', border: true },
  { id: 'threads', name: 'Threads', domains: ['threads.net', 'threads.com'], bg: '#000000', Icon: AtSign, border: true },
  { id: 'linkedin', name: 'LinkedIn', domains: ['linkedin.com'], bg: '#0A66C2', mark: 'in' },
  { id: 'pinterest', name: 'Pinterest', domains: ['pinterest.com', 'pin.it'], bg: '#E60023', mark: 'P' },
];

export function detectNetwork(url) {
  let host = '';
  try {
    host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  return NETWORKS.find(n => n.domains.some(d => host === d || host.endsWith(`.${d}`))) || null;
}

function NetworkBadge({ network, size = 28 }) {
  const style = {
    width: size, height: size, background: network ? network.bg : '#27272a',
    border: network?.border ? '1px solid #3f3f46' : 'none',
  };
  return (
    <span className="rounded-md flex items-center justify-center text-white font-bold shrink-0" style={style}>
      {!network ? <Link2 size={size * 0.5} className="text-zinc-400" />
        : network.Icon ? <network.Icon size={size * 0.55} strokeWidth={2.4} fill={network.id === 'youtube' ? '#fff' : 'none'} />
        : <span style={{ fontSize: size * (network.mark.length > 1 ? 0.42 : 0.6), lineHeight: 1 }}>{network.mark}</span>}
    </span>
  );
}

const toList = value => (value || '').split(/[\s,;]+/).filter(Boolean);

export default function SocialLinksEditor({ value, onChange }) {
  const links = toList(value);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const draftNetwork = draft.trim() ? detectNetwork(draft.trim()) : null;

  const add = () => {
    const url = draft.trim();
    if (!url) return;
    if (!detectNetwork(url)) {
      setError('No es un enlace de una red reconocida (Facebook, Instagram, TikTok, YouTube, X, Threads, LinkedIn, Pinterest).');
      return;
    }
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    if (links.some(l => l.toLowerCase() === normalized.toLowerCase())) {
      setError('Ese enlace ya está agregado.');
      return;
    }
    onChange([...links, normalized].join('\n'));
    setDraft('');
    setError('');
  };

  const remove = idx => onChange(links.filter((_, i) => i !== idx).join('\n'));

  return (
    <div className="space-y-2 min-w-0 w-full">
      {links.map((link, idx) => {
        const net = detectNetwork(link);
        return (
          <div key={link + idx} className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3 py-2 min-w-0 bg-[#141414] border border-[#2e2e2e] rounded-md">
            <NetworkBadge network={net} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-zinc-300">{net ? net.name : 'Enlace'}</div>
              <a href={link} target="_blank" rel="noreferrer" className="text-[13px] sm:text-sm text-zinc-400 hover:text-zinc-200 truncate block">{link}</a>
            </div>
            <button type="button" onClick={() => remove(idx)} title="Quitar"
              className="shrink-0 p-2 sm:p-1.5 rounded-md text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-colors">
              <X size={16} />
            </button>
          </div>
        );
      })}

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 bg-[#141414] border border-[#2e2e2e] rounded-md focus-within:border-zinc-500">
          <NetworkBadge network={draftNetwork} size={24} />
          <input
            type="url"
            value={draft}
            onChange={e => { setDraft(e.target.value); setError(''); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
            placeholder="https://instagram.com/tuempresa"
            aria-label="Enlace de una red social"
            className="flex-1 min-w-0 w-full bg-transparent text-base sm:text-sm text-zinc-200 outline-none"
          />
        </div>
        <button type="button" onClick={add} disabled={!draft.trim()} title="Agregar red"
          className="shrink-0 flex items-center justify-center gap-1 px-3 py-2.5 sm:py-2 rounded-md text-sm bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 disabled:opacity-40 transition-colors">
          <Plus size={16} /> Agregar
        </button>
      </div>
      {error && <span className="text-[11px] text-red-400 block">{error}</span>}
    </div>
  );
}
