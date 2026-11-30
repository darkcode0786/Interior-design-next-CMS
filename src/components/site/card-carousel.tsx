"use client";

import { useEffect, useState } from "react";

type Slide = { title: string; text: string; image?: string; alt: string; href: string };

export function CardCarousel({ items }: { items: Slide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [perView, setPerView] = useState(1);
  const count = items.length;

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const apply = () => setPerView(media.matches ? 3 : 1);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (paused || count <= perView) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), 3800);
    return () => window.clearInterval(timer);
  }, [paused, count, perView]);

  if (!count) return null;

  return (
    <div className="mt-12 overflow-hidden" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="flex transition-transform duration-[1100ms] ease-in-out" style={{ transform: `translateX(-${(100 / perView) * index}%)` }}>
        {items.map((item, itemIndex) => (
          <a key={`${item.title}-${itemIndex}`} href={item.href || undefined} className="block shrink-0 px-2" style={{ width: `${100 / perView}%` }}>
            <div className="zoom-frame aspect-[4/5] overflow-hidden bg-[var(--color-secondary)]">
              {item.image ? <img src={item.image} alt={item.alt} className="h-full w-full object-cover" /> : null}
            </div>
            <h3 className="mt-4 font-heading text-2xl">{item.title}</h3>
            {item.text ? <p className="mt-2 line-clamp-3 text-sm opacity-70">{item.text}</p> : null}
          </a>
        ))}
      </div>
    </div>
  );
}
