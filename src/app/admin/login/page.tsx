import { requestLoginCode, verifyLoginCode } from "@/server/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata = { title: "Sign in · Meridian" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string; email?: string }> }) {
  const query = await searchParams;
  const email = query.email ?? "";
  return (
    <main className="admin grid min-h-screen place-items-center px-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Meridian</p>
          <CardTitle className="text-4xl">Sign in</CardTitle>
          <p className="text-sm text-muted-foreground">Enter the Gmail address for your account. A one-time code will be sent there.</p>
        </CardHeader>
        <CardContent className="grid gap-6">
          {query.error ? <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{query.error}</p> : null}
          {query.notice ? <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">{query.notice}</p> : null}
          <form action={requestLoginCode} className="grid gap-4">
            <Label>Gmail<Input name="email" type="email" required autoComplete="username" defaultValue={email} placeholder="name@gmail.com" /></Label>
            <Button className="w-full" type="submit">Send code</Button>
          </form>
          {email ? (
            <form action={verifyLoginCode} className="grid gap-4 border-t border-border pt-6">
              <input type="hidden" name="email" value={email} />
              <Label>Code<Input name="code" inputMode="numeric" autoComplete="one-time-code" required placeholder="6-digit code" /></Label>
              <Button className="w-full" variant="secondary" type="submit">Sign in</Button>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
