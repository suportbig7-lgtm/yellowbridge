import { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { GDD_SECTIONS } from '../game/gddData';

interface CodexModalProps {
  open: boolean;
  onClose: () => void;
}

export function CodexModal({ open, onClose }: CodexModalProps) {
  const [activeTab, setActiveTab] = useState(GDD_SECTIONS[0].id);
  if (!open) return null;

  const section = GDD_SECTIONS.find((s) => s.id === activeTab) ?? GDD_SECTIONS[0];

  return (
    <div
      className="fixed inset-0 z-40 bg-[#17191F]/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Documentação e GDD de Yellow Bridgeth"
    >
      <div className="w-full max-w-3xl max-h-[86vh] bg-[#17191F] border border-[#F4C430]/45 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 bg-[#252B36] border-b border-[#E8E5DC]/12">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#F4C430]" />
            <h2 className="font-display text-lg font-bold text-[#E8E5DC]">
              Yellow Bridgeth — GDD, Direcção Artística & Arquitectura
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fechar documentação"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#17191F] text-[#E8E5DC] hover:text-[#F4C430] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex flex-wrap gap-1.5 px-5 py-3 bg-[#1d2129] border-b border-[#E8E5DC]/10">
          {GDD_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveTab(s.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === s.id
                  ? 'bg-[#F4C430] text-[#17191F]'
                  : 'bg-[#252B36] text-[#E8E5DC]/85 hover:text-[#F4C430]'
              }`}
            >
              {s.tabLabel}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto yb-scroll space-y-5">
          <h3 className="font-display text-xl font-extrabold text-[#F4C430]">{section.title}</h3>
          {section.blocks.map((block) => (
            <div key={block.heading} className="p-4 rounded-xl bg-[#252B36] border border-[#E8E5DC]/10">
              <h4 className="font-display font-bold text-sm text-[#E8E5DC] mb-2">{block.heading}</h4>
              <ul className="space-y-1.5">
                {block.items.map((item) => (
                  <li key={item} className="text-xs text-[#E8E5DC]/85 leading-relaxed flex items-start gap-2">
                    <span className="text-[#F4C430] font-bold">·</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
