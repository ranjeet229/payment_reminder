import {
  ArrowDownRight,
  ArrowRight,
  BellRing,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleCheck,
  Clock3,
  House,
  ShieldCheck,
  Sparkles,
  WalletCards,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";

const highlights = [
  {
    icon: CalendarCheck2,
    title: "Know what’s coming",
    description:
      "Keep household bills and recurring payments together in one clear monthly schedule.",
  },
  {
    icon: BellRing,
    title: "Get a useful heads-up",
    description:
      "Choose how many days ahead to schedule a reminder, plus the time and timezone.",
  },
  {
    icon: CheckCircle2,
    title: "Keep your own record",
    description:
      "Mark payment occurrences as paid and look back at their status and delivery history.",
  },
];

export default function HomePage() {
  return (
    <main className="marketing-page">
      <header className="marketing-header">
        <Link to="/" className="marketing-brand" aria-label="PayPing home">
          <span className="brand-mark"><BellRing size={18} /></span>
          <span>PayPing</span>
        </Link>
        <nav className="marketing-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#features">Features</a>
        </nav>
        <div className="marketing-actions">
          <Link className="marketing-signin" to="/signin">Sign in</Link>
          <Link className="button button-primary marketing-get-started" to="/signup">
            Get started <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <section className="marketing-hero">
        <div className="marketing-hero-copy">
          <div className="marketing-kicker"><span /> A calmer way to manage monthly payments</div>
          <h1>Make every payment feel <span>under control.</span></h1>
          <p className="marketing-lede">
            From household bills to staff salaries, PayPing helps you keep
            recurring payments organized and see what’s coming next.
          </p>
          <div className="marketing-hero-actions">
            <Link className="button button-primary marketing-primary-cta" to="/signup">
              Get started <ArrowRight size={16} />
            </Link>
            <Link className="marketing-secondary-cta" to="/dashboard">
              Explore the demo <ChevronRight size={16} />
            </Link>
          </div>
          <div className="marketing-promise">
            <span><Check size={14} /> One clear monthly schedule</span>
            <span><Check size={14} /> Built for real household routines</span>
          </div>
        </div>
        <div className="marketing-visual" aria-label="Illustration of the PayPing monthly payment dashboard">
          <div className="visual-orbit orbit-one" />
          <div className="visual-orbit orbit-two" />
          <div className="preview-card">
            <div className="preview-top">
              <div className="preview-title">
                <span className="preview-mini-mark"><BellRing size={14} /></span>
                <span><strong>Your month, organized</strong><small>Monthly payment overview</small></span>
              </div>
              <span className="preview-dots">•••</span>
            </div>
            <div className="preview-overview">
              <div>
                <small>UP NEXT</small>
                <strong>Your upcoming payments</strong>
                <span>See each payment and its due date in one place.</span>
              </div>
              <span className="preview-calendar"><CalendarCheck2 size={22} /></span>
            </div>
            <div className="preview-divider" />
            <div className="preview-list-label"><span>PAYMENT ROUTINE</span><span>STATUS</span></div>
            <div className="preview-payment">
              <span className="preview-payment-icon preview-home"><House size={16} /></span>
              <span className="preview-payment-copy"><strong>Household bills</strong><small>Recurring monthly payment</small></span>
              <span className="preview-status"><span /> Scheduled</span>
            </div>
            <div className="preview-payment">
              <span className="preview-payment-icon preview-staff"><WalletCards size={16} /></span>
              <span className="preview-payment-copy"><strong>Staff salaries</strong><small>Recurring monthly payment</small></span>
              <span className="preview-status"><span /> Scheduled</span>
            </div>
            <div className="preview-reminder">
              <span><BellRing size={15} /></span>
              <span><strong>A little notice goes a long way</strong><small>Set a reminder that fits your routine.</small></span>
              <ArrowDownRight size={16} />
            </div>
          </div>
          <div className="floating-note floating-note-top">
            <span className="floating-note-icon"><Clock3 size={15} /></span>
            <span><strong>Stay one step ahead</strong><small>Choose when to be reminded</small></span>
          </div>
          <div className="floating-note floating-note-bottom">
            <span className="floating-check"><CircleCheck size={17} /></span>
            <span><strong>Payment marked paid</strong><small>Your history stays up to date</small></span>
          </div>
          <div className="visual-sparkle sparkle-one"><Sparkles size={16} /></div>
          <div className="visual-sparkle sparkle-two"><Zap size={14} /></div>
        </div>
      </section>

      <section className="marketing-proof" aria-label="PayPing benefits">
        <span className="proof-caption">A little more clarity, every month</span>
        <div className="proof-items">
          <span><CalendarCheck2 size={16} /> Recurring payments</span>
          <span><BellRing size={16} /> Timely reminders</span>
          <span><ShieldCheck size={16} /> Clear payment history</span>
        </div>
      </section>

      <section className="marketing-features" id="features">
        <div className="marketing-section-heading">
          <span className="marketing-kicker"><span /> MADE FOR YOUR ROUTINE</span>
          <h2>Less mental bookkeeping.<br /><span>More peace of mind.</span></h2>
          <p>PayPing brings the details together, so your monthly routine feels simpler to manage.</p>
        </div>
        <div className="feature-grid">
          {highlights.map(({ icon: Icon, title, description }, index) => (
            <article className="feature-card" key={title}>
              <span className={`feature-icon feature-icon-${index}`}><Icon size={20} /></span>
              <span className="feature-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-how" id="how-it-works">
        <div>
          <span className="marketing-kicker"><span /> SIMPLE BY DESIGN</span>
          <h2>Your payment routine,<br />all in one place.</h2>
          <p>Add the recurring payments you manage, choose a due day and reminder schedule, then use your dashboard to stay on top of each occurrence.</p>
          <Link to="/dashboard" className="marketing-inline-link">Take a look at the demo <ArrowRight size={15} /></Link>
        </div>
        <div className="how-steps">
          <div className="how-step"><span>01</span><div><strong>Add a recurring payment</strong><small>Give it a name, amount, due day and category.</small></div></div>
          <div className="how-step"><span>02</span><div><strong>Set a reminder that suits you</strong><small>Pick how early to be reminded and the local time.</small></div></div>
          <div className="how-step"><span>03</span><div><strong>Keep the month in view</strong><small>Review what’s due and update each payment’s status.</small></div></div>
        </div>
      </section>

      <section className="marketing-bottom-cta">
        <span className="cta-decoration"><BellRing size={20} /></span>
        <div><h2>Make room for one less thing to remember.</h2><p>Bring your recurring payments into focus with PayPing.</p></div>
        <Link className="button button-primary" to="/signup">Get started <ArrowRight size={15} /></Link>
      </section>

      <footer className="marketing-footer">
        <Link to="/" className="marketing-brand"><span className="brand-mark"><BellRing size={16} /></span><span>PayPing</span></Link>
        <span>Never Miss a Payment. Stay in Control.</span>
        <Link to="/signin">Sign in <ArrowRight size={13} /></Link>
      </footer>
    </main>
  );
}
