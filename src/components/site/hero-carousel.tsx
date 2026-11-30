"use client";

import { useEffect, useState } from "react";

type Slide = { url: string; alt: string };

export function HeroCarousel({
  slides,
  children,
}: {
  slides: Slide[];
  children: React.ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const count = slides.length;

  useEffect(() => {
    if (count < 2) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), 5600);
    return () => window.clearInterval(timer);
  }, [count]);

  return (
    <section className="relative flex min-h-[100svh] items-end overflow-hidden text-white">
      {slides.map((slide, slideIndex) => (
        <img
          key={slide.url}
          src={slide.url}
          alt={slideIndex === index ? slide.alt : ""}
          className={`absolute inset-0 h-full w-full object-cover transition-all duration-[1400ms] ease-in-out ${slideIndex === index ? "scale-100 opacity-100" : "scale-105 opacity-0"}`}
        />
      ))}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-black/80 via-black/45 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/20" />
      <div className="site-container relative z-10 pb-16 pt-28">{children}</div>
    </section>
  );
}
