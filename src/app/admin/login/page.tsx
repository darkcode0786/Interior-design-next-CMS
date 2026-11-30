import { login } from "@/server/actions/auth";

export const metadata = { title: "Sign in · Meridian" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const query = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f1eb] px-6">
      <form action={login} className="admin-card w-full max-w-md p-8">
        <p className="text-xs uppercase tracking-[0.2em] text-[#8a8175]">Meridian</p>
        <h1 className="mt-2 font-serif text-4xl">Sign in</h1>
        <p className="mt-2 text-sm text-[#5c564e]">One CMS for every website. The industry lives in the content, not the code.</p>
        {query.error ? <p className="mt-4 border border-[#e4c7c1] px-3 py-2 text-sm">{query.error}</p> : null}
        <label className="admin-label mt-6">Email<input className="admin-input" name="email" type="email" required autoComplete="username" /></label>
        <label className="admin-label mt-3">Password<input className="admin-input" name="password" type="password" required autoComplete="current-password" /></label>
        <button className="admin-button mt-6 w-full" type="submit">Enter</button>
        {process.env.NODE_ENV === "development" ? <p className="mt-4 text-xs text-[#8a8175]">Development accounts are in .env.example. Change them before a public deploy.</p> : null}
      </form>
    </main>
  );
}
