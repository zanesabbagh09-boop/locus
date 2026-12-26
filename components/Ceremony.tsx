"use client";

import { useEffect, type CSSProperties } from "react";
import Link from "next/link";
import MathText from "@/components/MathText";
import { PROBLEM_COLORS, type ProblemStatus } from "@/lib/social/problems";

// The moment a problem is settled. The page goes dark; the problem is read out; "open" is struck and the
// verdict takes its place; both names go on it. Then: see it on \problems.

export default function Ceremony({ no, status, statement, poser, solver, paper, onClose }: { no: number; status: ProblemStatus; statement: string; poser: string; solver: string; paper: { title: string; slug: string }; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = before;
    };
  }, [onClose]);
  const color = PROBLEM_COLORS[status];
  const late = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` });
  return (
    <div role="dialog" aria-modal="true" aria-label={`Problem ${no} is settled`} className="locus-fade-fast fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/92 px-6 py-10 text-center">
      <div className="w-full max-w-[640px]">
        <p className="locus-fade font-mono text-[13px] text-[#b3b3b3]" style={late(0.2)}>
          problem {no},{" "}
          <span className="relative inline-block">
            <span className="locus-fade text-[#8f8f8f] line-through" style={late(0.2)}>
              open
            </span>
          </span>{" "}
          <span className="locus-fade" style={{ ...late(1.9), color }}>
            {status} ∎
          </span>
        </p>
        <p className="locus-fade mt-4 text-[24px] leading-[1.35] text-[#ffffff] md:text-[28px]" style={late(0.7)}>
          <MathText inline text={statement} />
        </p>
        <p className="locus-fade mt-6 text-[18px] leading-8 text-[#e6e6e6]" style={late(2.9)}>
          Posed by <b className="font-normal text-[#ffffff]">{poser}</b>. {status === "proved" ? "Proved" : "Refuted"} by <b className="font-normal text-[#ffffff]">{solver}</b>, in <i>{paper.title}</i>.
        </p>
        <p className="locus-fade mt-2 font-mono text-[12px] text-[#8f8f8f]" style={late(3.4)}>
          % both names are on it now.
        </p>
        <p className="locus-fade mt-8 flex flex-wrap items-center justify-center gap-3 font-mono text-[13px]" style={late(3.8)}>
          <Link href={`/problems#problem-${no}`} className="border border-[#ffffff] bg-[#ffffff] px-4 py-2 lowercase text-black transition-colors hover:bg-transparent hover:text-[#ffffff]">
            see it on \problems
          </Link>
          <button type="button" onClick={onClose} className="px-2 py-2 text-[#b3b3b3] underline-offset-4 hover:text-[#e6e6e6] hover:underline">
            done
          </button>
        </p>
      </div>
    </div>
  );
}
