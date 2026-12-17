import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
      <h1 className="text-3xl font-bold text-slate-900">Page Not Found</h1>
      <p className="text-sm text-slate-500 mt-2 mb-6">
        The Apotheca page you requested does not exist.
      </p>
      <Link
        href="/"
        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
      >
        Back to Apotheca Portal
      </Link>
    </div>
  );
}
