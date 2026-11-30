"use client";

import { useEffect, useState } from "react";

export type TestimonialSlide = {
  quote: string;
  name: string;
  role: string;
  image?: string;
};

export function TestimonialCarousel({ slides }: { slides: TestimonialSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (paused || count < 2) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), 5000);
    return () => window.clearInterval(timer);
  }, [paused, count]);

  if (!count) return null;
  const go = (next: number) => setIndex((next + count) % count);

  return (
    <div className="mt-10" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="overflow-hidden">
        <div className="flex transition-transform duration-[1100ms] ease-in-out" style={{ transform: `translateX(-${index * 100}%)` }}>
          {slides.map((slide, slideIndex) => (
            <blockquote key={slideIndex} className="w-full shrink-0 overflow-hidden border border-current/10 bg-[var(--color-background)] shadow-sm md:grid md:grid-cols-[1.1fr_.9fr]">
              {slide.image ? <img src={slide.image} alt="" className="aspect-[16/10] h-full w-full object-cover md:aspect-auto md:min-h-80" /> : null}
              <div className="flex flex-col justify-center p-8 md:p-12">
                <p className="font-heading text-3xl leading-tight md:text-4xl">“{slide.quote}”</p>
                <footer className="mt-6 text-sm opacity-70">{slide.name}{slide.role ? ` · ${slide.role}` : ""}</footer>
              </div>
            </blockquote>
          ))}
        </div>
      </div>
      {count > 1 ? (
        <div className="mt-5 flex items-center justify-between">
          <div className="flex gap-2">
            {slides.map((slide, dot) => (
              <button key={slide.name + dot} type="button" aria-label={`Show testimonial ${dot + 1}`} className={`h-2.5 w-2.5 rounded-full ${dot === index ? "bg-[var(--color-primary)]" : "bg-current/25"}`} onClick={() => go(dot)} />
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => go(index - 1)} aria-label="Previous testimonial">Prev</button>
            <button type="button" className="btn-secondary" onClick={() => go(index + 1)} aria-label="Next testimonial">Next</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
