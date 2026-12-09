import { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandWordmark } from '@/components/brand/BrandMark';
import TarsiMascot from '@/components/brand/TarsiMascot';

// ---------- Content ----------

const NAV_ITEMS = [
  { id: 'why-tarsiq', label: 'Why tarsIQ' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'fairness', label: 'Fairness' },
];

const FEATURES = [
  {
    title: 'Material-Grounded AI Quizzes',
    description:
      'Upload lecture PDFs, syllabi, or study notes and generate difficulty-tagged quizzes strictly from what was taught. Proctors can refine every question and timer before publishing.',
  },
  {
    title: 'AI Micro-Defense & Human Review',
    description:
      'Unusual pace or tab switches never trigger automatic penalties. Test takers explain their thinking in a short check-in, and a human proctor makes the final call.',
  },
  {
    title: 'Focused Timed Exams',
    description:
      'Countdown timers and locked exam boundaries keep every assessment fair and distraction-free, without invasive webcams or surveillance.',
  },
  {
    title: 'One Account, Shared Rooms',
    description:
      'No separate role sign-ups. Create a room with a 6-character Join Code to proctor, or join any room with a code to study and take exams.',
  },
];

const STEPS = [
  {
    title: 'Create or join a room',
    description:
      'Start a room as a Proctor to get a 6-character Join Code, or enter a code to join as a Test Taker.',
  },
  {
    title: 'Upload materials & publish quizzes',
    description:
      'Proctors upload PDFs or notes, generate difficulty-tagged questions from those files, and customize questions and timers.',
  },
  {
    title: 'Take locked exams & verify fairly',
    description:
      'Test Takers complete timed exams in a locked interface. Flagged activity triggers an AI Micro-Defense check-in before the Proctor decides.',
  },
];

// ---------- Reusable styles ----------

const container = 'mx-auto w-full max-w-6xl px-4 sm:px-6';
const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-900';
const outlineButton =
  'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-900 hover:bg-slate-50';

// ---------- Small building blocks ----------

function SectionTitle({ eyebrow, title, description }) {
  return (
    <div className="mb-12 max-w-2xl">
      <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-bold text-slate-900 sm:text-4xl">{title}</h2>
      <p className="mt-4 text-slate-500">{description}</p>
    </div>
  );
}

// ---------- Page sections ----------

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-0 z-30 border-b border-slate-200 bg-white">
      <div className={`${container} flex h-[72px] items-center justify-between`}>
        <Link to="/">
          <BrandWordmark size={40} />
        </Link>

        <nav className="hidden gap-6 text-sm font-medium text-slate-500 md:flex">
          {NAV_ITEMS.map(({ id, label }) => (
            <a key={id} href={`#${id}`} className="hover:text-slate-900">
              {label}
            </a>
          ))}
        </nav>

        <div className="hidden gap-3 md:flex">
          <Link to="/login" className={outlineButton}>
            Sign in
          </Link>
          <Link to="/register" className={primaryButton}>
            Get started
          </Link>
        </div>

        <button
          type="button"
          aria-label="Toggle menu"
          onClick={() => setMenuOpen(!menuOpen)}
          className="md:hidden"
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {menuOpen && (
        <nav className="flex flex-col gap-3 border-t border-slate-200 bg-white p-4 md:hidden">
          {NAV_ITEMS.map(({ id, label }) => (
            <a key={id} href={`#${id}`} onClick={() => setMenuOpen(false)}>
              {label}
            </a>
          ))}
          <Link to="/login" className={outlineButton}>
            Sign in
          </Link>
          <Link to="/register" className={primaryButton}>
            Get started
          </Link>
        </nav>
      )}
    </header>
  );
}

function Hero() {
  return (
    <main className="border-b border-slate-200 bg-white">
      <div className={`${container} grid items-center gap-8 py-20 md:grid-cols-2`}>
        <div className="space-y-6">
          <h1 className="text-4xl font-bold text-slate-900 sm:text-5xl">
            Smarter quizzes. <span className="text-blue-600">Fairer results.</span> Lasting
            knowledge.
          </h1>
          <p className="text-lg text-slate-500">
            Turn study materials into AI-generated timed quizzes inside shared rooms. Earn fair
            results through locked exams, AI Micro-Defense check-ins, and human review.
          </p>
          <div className="flex gap-3">
            <Link to="/register" className={primaryButton}>
              Get started <ArrowRight className="h-4 w-4" />
            </Link>
            <a href="#how-it-works" className={outlineButton}>
              See how it works
            </a>
          </div>
        </div>

        <div className="hidden justify-center md:flex">
          <div className="w-80">
            <TarsiMascot size="100%" animate />
          </div>
        </div>
      </div>
    </main>
  );
}

function WhySection() {
  return (
    <section id="why-tarsiq" className="scroll-mt-20 bg-slate-50 py-20">
      <div className={container}>
        <SectionTitle
          eyebrow="Why tarsIQ"
          title="Built for fair exams and genuine mastery"
          description="Online assessments shouldn't be a choice between generic quizzes and invasive surveillance. In tarsIQ, every question comes from real study materials."
        />

        <div className="grid gap-6 md:grid-cols-2">
          {FEATURES.map(({ title, description }, index) => (
            <div key={title} className="rounded-xl border border-slate-200 bg-white p-6">
              <span className="font-mono text-sm text-slate-400">0{index + 1}</span>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-slate-500">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-20 bg-white py-20">
      <div className={container}>
        <SectionTitle
          eyebrow="How it works"
          title="A clearer path from materials to fair results"
          description="One transparent flow, from uploading course files to human Proctor review."
        />

        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map(({ title, description }, index) => (
            <div key={title}>
              <p className="font-mono text-sm font-semibold text-blue-600">STEP 0{index + 1}</p>
              <h3 className="mt-3 text-xl font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-slate-500">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FairnessSection() {
  return (
    <section id="fairness" className="scroll-mt-20 border-y border-slate-200 bg-slate-50 py-20">
      <div className={`${container} max-w-3xl`}>
        <p className="text-sm font-semibold uppercase tracking-wider text-teal-700">
          Responsible by design
        </p>
        <h2 className="mt-3 text-3xl font-bold text-slate-900 sm:text-4xl">
          Support, not surveillance.
        </h2>
        <p className="mt-4 font-semibold text-slate-900">
          Transparent signals. Informed consent. Human decisions.
        </p>
        <p className="mt-2 text-slate-500">
          Behavioral signals and AI Micro-Defense check-ins never alter quiz scores or auto-fail an
          attempt. They only give Proctors fair context to verify real understanding.
        </p>
      </div>
    </section>
  );
}

function CallToAction() {
  return (
    <section className="bg-white py-20">
      <div className={`${container} text-center`}>
        <h2 className="text-3xl font-bold text-slate-900">Ready for fairer assessments?</h2>
        <p className="mt-3 text-slate-500">
          Create one account to proctor rooms or join with a 6-character code.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/register" className={primaryButton}>
            Get started <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/login" className={outlineButton}>
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white py-6">
      <div className={`${container} flex items-center justify-between`}>
        <BrandWordmark size={36} />
        <p className="text-sm text-slate-500">© 2026 tarsIQ</p>
      </div>
    </footer>
  );
}

// ---------- Page ----------

export default function HomePage() {
  return (
    <div className="pt-[72px] text-slate-900">
      <Header />
      <Hero />
      <WhySection />
      <HowItWorksSection />
      <FairnessSection />
      <CallToAction />
      <Footer />
    </div>
  );
}
