"use client";

import { useEffect, useRef, useState } from "react";
import PaperPresent, { type PresentState, type PresentStop } from "@/components/PaperPresent";
import { SEMINAR_LIMITS, endSeminar, joinSeminar, type Question, type Room, type Seminar } from "@/lib/social/seminar";

// A seminar's room: the talk fills the screen (\present); the host moves it and everyone else's screen
// follows. In the corner: how many are here, and the questions, most wanted first. Anyone can ask and vote a
// question up; the host marks them answered and ends the seminar.

const FIRST: PresentState = { page: 1, part: 0, closeUp: true, blank: false, dot: null };

export default function SeminarRoom({ seminar, title, pdfUrl, stops, me, onClose }: { seminar: Seminar; title: string; pdfUrl: string; stops: PresentStop[]; me: { id: string | null; name: string }; onClose: () => void }) {
  const host = !!me.id && me.id === seminar.hostId;
  const [lead, setLead] = useState<PresentState>(FIRST);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [here, setHere] = useState({ count: 1, host });
  const [over, setOver] = useState(false);
  const [text, setText] = useState("");
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(true);
  const room = useRef<Room | null>(null);

  useEffect(() => {
    const joined = joinSeminar(seminar, me, { place: setLead, questions: setQuestions, audience: (count, hostHere) => setHere({ count, host: hostHere }), over: () => setOver(true) });
    room.current = joined;
    return () => {
      room.current = null;
      joined.leave();
    };
    // (the room is joined once: who you are doesn't change inside it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seminar.id]);

  const ask = () => {
    if (!text.trim()) return;
    room.current?.ask(text);
    setText("");
  };
  const finish = () => {
    room.current?.close();
    endSeminar(seminar.id).catch(() => {});
    onClose();
  };
  const queue = [...questions].sort((a, b) => Number(a.answered) - Number(b.answered) || b.votes - a.votes || a.at - b.at);
  const waiting = queue.filter((q) => !q.answered).length;

  return (
    <PaperPresent title={seminar.title || title} pdfUrl={pdfUrl} stops={stops} onClose={onClose} label={"\\seminar"} lead={host ? null : lead} onMove={host ? (state) => room.current?.move(state) : undefined}>
      <div data-room className="absolute bottom-4 right-4 w-[min(340px,calc(100vw-2rem))] border border-[#586e75] bg-black/90 font-mono text-[12.5px] text-[#93a1a1]">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left">
          <span className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${over ? "bg-[#586e75]" : here.host ? "motion-safe:animate-pulse bg-error" : "bg-[#b58900]"}`} />
            <span className="text-[#eee8d5]">{over ? "ended" : here.host ? "live" : "waiting for the host"}</span>
            <span>
              · {here.count} {here.count === 1 ? "person" : "people"} here
            </span>
          </span>
          <span>
            {waiting > 0 ? `${waiting} ${waiting === 1 ? "question" : "questions"} ` : ""}
            {open ? "▾" : "▴"}
          </span>
        </button>
        {open && (
          <div className="border-t border-[#33444a] px-3.5 py-3">
            {over ? (
              <p className="text-[#eee8d5]">
                The seminar has ended.{" "}
                <button type="button" onClick={onClose} className="text-[#ffc53d] underline-offset-4 hover:underline">
                  leave the room →
                </button>
              </p>
            ) : (
              <>
                {queue.length === 0 ? (
                  <p className="leading-5 text-[#839496]">% no questions yet. {host ? "they'll queue up here as people ask." : "ask one: the room can vote it up."}</p>
                ) : (
                  <ol className="flex max-h-[38vh] flex-col gap-2 overflow-y-auto pr-1">
                    {queue.map((q) => (
                      <li key={q.id} className={`flex items-start gap-2.5 ${q.answered ? "opacity-45" : ""}`}>
                        <button
                          type="button"
                          disabled={voted.has(q.id) || q.answered}
                          onClick={() => {
                            room.current?.vote(q.id);
                            setVoted(new Set(voted).add(q.id));
                          }}
                          title="I'd like this answered too"
                          className="flex w-8 shrink-0 flex-col items-center border border-[#33444a] py-0.5 text-[#eee8d5] transition-colors enabled:hover:border-[#ffc53d] enabled:hover:text-[#ffc53d] disabled:text-[#ffc53d]"
                        >
                          <span className="text-[9px] leading-none">▲</span>
                          <span className="tabular-nums leading-tight">{q.votes}</span>
                        </button>
                        <span className="min-w-0 flex-1">
                          <span className={`block font-serif text-[15.5px] leading-snug text-[#eee8d5] [overflow-wrap:anywhere] ${q.answered ? "line-through" : ""}`}>{q.text}</span>
                          <span className="text-[11px] text-[#839496]">
                            {q.name}
                            {host && (
                              <button type="button" onClick={() => room.current?.answer(q.id)} className="ml-3 text-[#93a1a1] underline-offset-4 hover:text-[#ffc53d] hover:underline">
                                {q.answered ? "not answered" : "answered ✓"}
                              </button>
                            )}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask();
                  }}
                >
                  <input value={text} onChange={(e) => setText(e.target.value.slice(0, SEMINAR_LIMITS.question))} placeholder={host ? "add a question yourself…" : "ask a question…"} aria-label="A question for the room" className="min-w-0 flex-1 border border-[#33444a] bg-transparent px-2.5 py-1.5 text-[#eee8d5] outline-none placeholder:text-[#839496] focus:border-[#ffc53d]" />
                  <button type="submit" disabled={!text.trim()} className="border border-[#586e75] px-2.5 text-[#eee8d5] transition-colors enabled:hover:border-[#ffc53d] enabled:hover:text-[#ffc53d] disabled:opacity-40">
                    ask
                  </button>
                </form>
                {!host && !here.host && <p className="mt-2 text-[11px] leading-4 text-[#839496]">% questions are kept once the host is in the room.</p>}
                {host && (
                  <button type="button" onClick={finish} className="mt-3 text-[#93a1a1] underline-offset-4 hover:text-error hover:underline">
                    end the seminar
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </PaperPresent>
  );
}
