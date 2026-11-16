import { ApiHealth } from "@/components/api-health";

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-16 text-slate-900">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
        <p className="text-sm font-medium text-slate-500">
          Development Environment
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          AI Robotics Lab Management System
        </h1>
        <p className="mt-4 text-slate-600">Version 0.1.0</p>
        <div className="mt-8 border-t border-slate-100 pt-6">
          <ApiHealth />
        </div>
      </section>
    </main>
  );
}
