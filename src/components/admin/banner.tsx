import { Card, CardContent } from "@/components/ui/card";

export function Banner({ notice, error }: { notice?: string; error?: string }) {
  if (!notice && !error) return null;
  return (
    <Card className={`mb-6 ${error ? "border-destructive/30 bg-destructive/5" : "border-emerald-200 bg-emerald-50"}`}>
      <CardContent className="p-3 text-sm">{error || notice}</CardContent>
    </Card>
  );
}

export function Title({ title, text }: { title: string; text?: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-admin-serif text-4xl">{title}</h1>
      {text ? <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{text}</p> : null}
    </div>
  );
}
