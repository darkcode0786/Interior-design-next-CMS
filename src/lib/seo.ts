import type { Metadata } from "next";

export type SeoShape = {
  title: string;
  description: string;
  focusKeyword: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string | null;
  twitterTitle: string;
  twitterDescription: string;
  twitterImageUrl: string | null;
  keywords: string;
  author: string;
  locale: string;
  robotsIndex: boolean;
  robotsFollow: boolean;
  structuredData: Record<string, unknown> | null;
};

export const emptySeo = (title = "", description = ""): SeoShape => ({
  title,
  description,
  focusKeyword: "",
  canonicalUrl: "",
  ogTitle: "",
  ogDescription: "",
  ogImageUrl: null,
  twitterTitle: "",
  twitterDescription: "",
  twitterImageUrl: null,
  keywords: "",
  author: "",
  locale: "en_IN",
  robotsIndex: true,
  robotsFollow: true,
  structuredData: null,
});

export function seoMetadata(seo: SeoShape, fallbackTitle: string): Metadata {
  const title = seo.title || fallbackTitle;
  const description = seo.description || undefined;
  const image = seo.ogImageUrl || seo.twitterImageUrl || undefined;
  return {
    title,
    description,
    keywords: seo.keywords || seo.focusKeyword || undefined,
    authors: seo.author ? [{ name: seo.author }] : undefined,
    alternates: seo.canonicalUrl ? { canonical: seo.canonicalUrl } : undefined,
    robots: { index: seo.robotsIndex, follow: seo.robotsFollow },
    openGraph: {
      title: seo.ogTitle || title,
      description: seo.ogDescription || description,
      locale: seo.locale || undefined,
      images: image ? [image] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: seo.twitterTitle || seo.ogTitle || title,
      description: seo.twitterDescription || seo.ogDescription || description,
      images: seo.twitterImageUrl || image ? [seo.twitterImageUrl || image!] : undefined,
    },
  };
}

export function serviceSchema(input: {
  name: string;
  description: string;
  urlPath: string;
  image?: string;
  area?: string;
  rating?: string;
  reviewCount?: string;
  faqs: { question: string; answer: string }[];
}) {
  const service: Record<string, unknown> = {
    "@type": "Service",
    name: input.name,
    description: input.description,
    url: input.urlPath,
    areaServed: input.area || "India",
    provider: { "@type": "ProfessionalService", name: "DreamsDesign" },
  };
  if (input.image) service.image = input.image;
  if (input.rating && input.reviewCount) {
    service.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: input.rating,
      reviewCount: input.reviewCount,
      bestRating: "5",
    };
  }
  const graph: Record<string, unknown>[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "/" },
        { "@type": "ListItem", position: 2, name: input.name, item: input.urlPath },
      ],
    },
    service,
  ];
  if (input.faqs.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: input.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: { "@type": "Answer", text: faq.answer },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export function faqsOf(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const record = item as { question?: unknown; answer?: unknown };
    const question = String(record.question ?? "").trim();
    const answer = String(record.answer ?? "").trim();
    return question && answer ? [{ question, answer }] : [];
  });
}

export function jsonLd(data: Record<string, unknown> | null) {
  if (!data || Array.isArray(data)) return null;
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
