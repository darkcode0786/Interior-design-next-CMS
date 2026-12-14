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
  const [perView, setPerView] = useState(1);
  const count = slides.length;
  const maxIndex = Math.max(count - perView, 0);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const apply = () => setPerView(media.matches ? 2 : 1);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    setIndex((current) => Math.min(current, maxIndex));
  }, [maxIndex]);

  useEffect(() => {
    if (paused || maxIndex === 0) return;
    const timer = window.setInterval(() => setIndex((current) => (current >= maxIndex ? 0 : current + 1)), 5000);
    return () => window.clearInterval(timer);
  }, [paused, maxIndex]);

  if (!count) return null;
  const go = (next: number) => setIndex(Math.min(Math.max(next, 0), maxIndex));

  return (
    <div className="mt-10" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="overflow-hidden">
        <div className="flex transition-transform duration-[1100ms] ease-in-out" style={{ transform: `translateX(-${(100 / perView) * index}%)` }}>
          {slides.map((slide, slideIndex) => (
            <blockquote key={slideIndex} className="shrink-0 px-2" style={{ width: `${100 / perView}%` }}>
              <div className="h-full overflow-hidden border border-current/10 bg-[var(--color-background)] shadow-sm">
                {slide.image ? <img src={slide.image} alt="" className="aspect-[16/10] w-full object-cover" /> : null}
                <div className="p-6 md:p-8">
                  <p className="font-heading text-2xl leading-tight md:text-3xl">“{slide.quote}”</p>
                  <footer className="mt-6 text-sm opacity-70">{slide.name}{slide.role ? ` · ${slide.role}` : ""}</footer>
                </div>
              </div>
            </blockquote>
          ))}
        </div>
      </div>
      {maxIndex > 0 ? (
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => go(index - 1)} aria-label="Previous testimonials">Prev</button>
          <button type="button" className="btn-secondary" onClick={() => go(index + 1)} aria-label="Next testimonials">Next</button>
        </div>
      ) : null}
    </div>
  );
}
