import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Shield,
  Lock,
  Users,
  KeyRound,
  Clock,
  ScrollText,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  FileCheck2,
  Database,
  Mail,
  Building2,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState(0);
  const [contactSent, setContactSent] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const { t } = useTranslation();

  const FEATURES = [
    { icon: Lock, title: t('landing.features.items.vaultTitle'), desc: t('landing.features.items.vaultDesc') },
    { icon: KeyRound, title: t('landing.features.items.encTitle'), desc: t('landing.features.items.encDesc') },
    { icon: Users, title: t('landing.features.items.benTitle'), desc: t('landing.features.items.benDesc') },
    { icon: Shield, title: t('landing.features.items.trTitle'), desc: t('landing.features.items.trDesc') },
    { icon: Clock, title: t('landing.features.items.condTitle'), desc: t('landing.features.items.condDesc') },
    { icon: ScrollText, title: t('landing.features.items.auditTitle'), desc: t('landing.features.items.auditDesc') },
  ];

  const STEPS = [
    { num: '01', title: t('landing.howItWorks.steps.s1Title'), desc: t('landing.howItWorks.steps.s1Desc') },
    { num: '02', title: t('landing.howItWorks.steps.s2Title'), desc: t('landing.howItWorks.steps.s2Desc') },
    { num: '03', title: t('landing.howItWorks.steps.s3Title'), desc: t('landing.howItWorks.steps.s3Desc') },
    { num: '04', title: t('landing.howItWorks.steps.s4Title'), desc: t('landing.howItWorks.steps.s4Desc') },
    { num: '05', title: t('landing.howItWorks.steps.s5Title'), desc: t('landing.howItWorks.steps.s5Desc') },
    { num: '06', title: t('landing.howItWorks.steps.s6Title'), desc: t('landing.howItWorks.steps.s6Desc') },
  ];

  const FAQS = [
    { q: t('landing.faq.q1'), a: t('landing.faq.a1') },
    { q: t('landing.faq.q2'), a: t('landing.faq.a2') },
    { q: t('landing.faq.q3'), a: t('landing.faq.a3') },
    { q: t('landing.faq.q4'), a: t('landing.faq.a4') },
  ];

  const handleContactSubmit = (e) => {
    e.preventDefault();
    setContactSent(true);
  };

  return (
    <div className="min-h-screen bg-[#F7F9FB] text-[#263445]">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="LegacyGuard Home">
            <BrandLogo variant="dark" size="md" />
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#263445]">
            <a href="#home" className="hover:text-[#397F78] transition-colors">{t('landing.nav.home')}</a>
            <a href="#features" className="hover:text-[#397F78] transition-colors">{t('landing.nav.features')}</a>
            <a href="#how-it-works" className="hover:text-[#397F78] transition-colors">{t('landing.nav.howItWorks')}</a>
            <a href="#security" className="hover:text-[#397F78] transition-colors">{t('landing.nav.security')}</a>
            <a href="#about" className="hover:text-[#397F78] transition-colors">{t('landing.nav.about')}</a>
            <a href="#contact" className="hover:text-[#397F78] transition-colors">{t('landing.nav.contact')}</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher />
            <Link to="/login" className="hidden sm:inline-flex enterprise-btn-secondary">
              {t('landing.nav.login')}
            </Link>
            <Link to="/register" className="hidden sm:inline-flex enterprise-btn-primary">
              {t('landing.nav.getStarted')}
            </Link>
            <button
              onClick={() => setMobileMenu(!mobileMenu)}
              className="lg:hidden rounded-md border border-[#E2E8F0] p-1.5 text-[#263445]"
              aria-label="Menu"
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-4 space-y-2 text-sm font-medium">
            <a href="#home" onClick={() => setMobileMenu(false)} className="block py-1.5">{t('landing.nav.home')}</a>
            <a href="#features" onClick={() => setMobileMenu(false)} className="block py-1.5">{t('landing.nav.features')}</a>
            <a href="#how-it-works" onClick={() => setMobileMenu(false)} className="block py-1.5">{t('landing.nav.howItWorks')}</a>
            <a href="#security" onClick={() => setMobileMenu(false)} className="block py-1.5">{t('landing.nav.security')}</a>
            <a href="#about" onClick={() => setMobileMenu(false)} className="block py-1.5">{t('landing.nav.about')}</a>
            <a href="#contact" onClick={() => setMobileMenu(false)} className="block py-1.5">{t('landing.nav.contact')}</a>
            <div className="flex gap-2 pt-2">
              <Link to="/login" className="enterprise-btn-secondary flex-1">{t('landing.nav.login')}</Link>
              <Link to="/register" className="enterprise-btn-primary flex-1">{t('landing.nav.getStarted')}</Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded border border-[#E2E8F0] bg-[#F7F9FB] px-3 py-1 text-xs font-medium text-[#315A78]">
                <Shield className="h-3.5 w-3.5 text-[#397F78] shrink-0" />
                <span>{t('landing.hero.badge')}</span>
              </div>
              <h1 className="mt-5 text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#142B45] leading-tight">
                {t('landing.hero.title')}
              </h1>
              <p className="mt-4 max-w-2xl text-base sm:text-lg text-[#64748B] leading-relaxed">
                {t('landing.hero.subtitle')}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/register" className="enterprise-btn-primary px-6 py-2.5">
                  <span>{t('landing.hero.ctaPrimary')}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#features" className="enterprise-btn-secondary px-6 py-2.5">
                  {t('landing.hero.ctaSecondary')}
                </a>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-[#E2E8F0] pt-6 text-xs text-[#64748B]">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" /> {t('landing.hero.trust1')}
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" /> {t('landing.hero.trust2')}
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" /> {t('landing.hero.trust3')}
                </span>
              </div>
            </div>

            {/* Enterprise Vault Workflow Visual */}
            <div className="lg:col-span-5">
              <div className="rounded-md border border-[#E2E8F0] bg-[#F7F9FB] p-5 shadow-card">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full bg-[#15803D]" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#142B45]">
                      {t('landing.hero.diagramTitle')}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#397F78]">AES-256-GCM</span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="rounded border border-[#E2E8F0] bg-white p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#142B45]">{t('landing.hero.diagram1Title')}</span>
                      <span className="rounded bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-[#397F78]">
                        {t('status.Locked')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">{t('landing.hero.diagram1Desc')}</p>
                  </div>

                  <div className="rounded border border-[#E2E8F0] bg-white p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#142B45]">{t('landing.hero.diagram2Title')}</span>
                      <span className="font-mono text-[11px] text-[#315A78]">{t('landing.hero.diagram2Badge')}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {[1, 2, 3].map((num) => (
                        <div key={num} className="rounded border border-[#E2E8F0] bg-[#F7F9FB] px-2 py-1.5 text-center">
                          <p className="text-[11px] font-medium text-[#263445]">
                            {t('landing.hero.diagram2Trustee')} {num}
                          </p>
                          <p className="text-[10px] text-[#64748B]">{t('landing.hero.diagram2Share', { num })}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded border border-[#E2E8F0] bg-[#142B45] p-3.5 text-white">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{t('landing.hero.diagram3Title')}</span>
                      <FileCheck2 className="h-4 w-4 text-[#397F78]" />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                      {t('landing.hero.diagram3Desc')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#397F78]">{t('landing.features.eyebrow')}</p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#142B45]">{t('landing.features.title')}</h2>
            <p className="mt-3 text-sm sm:text-base text-[#64748B]">{t('landing.features.subtitle')}</p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="enterprise-card p-6 hover:border-[#315A78]/50 transition-colors">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F7F9FB] text-[#142B45]">
                    <Icon className="h-5 w-5 text-[#397F78]" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[#142B45]">{f.title}</h3>
                  <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-y border-[#E2E8F0] bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#397F78]">{t('landing.howItWorks.eyebrow')}</p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#142B45]">{t('landing.howItWorks.title')}</h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.num} className="rounded-md border border-[#E2E8F0] bg-[#F7F9FB] p-5">
                <span className="font-mono text-xs font-semibold text-[#397F78]">
                  {t('landing.howItWorks.stepLabel', { num: s.num })}
                </span>
                <h3 className="mt-2 text-base font-semibold text-[#142B45]">{s.title}</h3>
                <p className="mt-1.5 text-sm text-[#64748B] leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security Section */}
      <section id="security" className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#397F78]">{t('landing.security.eyebrow')}</p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#142B45]">{t('landing.security.title')}</h2>
              <p className="mt-3 text-sm sm:text-base text-[#64748B] leading-relaxed">{t('landing.security.subtitle')}</p>
              <div className="mt-6 space-y-4">
                {[
                  { title: t('landing.security.p1Title'), desc: t('landing.security.p1Desc') },
                  { title: t('landing.security.p2Title'), desc: t('landing.security.p2Desc') },
                  { title: t('landing.security.p3Title'), desc: t('landing.security.p3Desc') },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#397F78] shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-[#142B45]">{item.title}</h4>
                      <p className="text-sm text-[#64748B]">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div id="about" className="lg:col-span-6">
              <div className="enterprise-card p-6 sm:p-8">
                <div className="flex items-center gap-2.5 text-[#142B45]">
                  <Building2 className="h-5 w-5 text-[#397F78]" />
                  <h3 className="text-lg font-semibold">{t('landing.security.whyTitle')}</h3>
                </div>
                <p className="mt-3 text-sm text-[#64748B] leading-relaxed">{t('landing.security.whyDesc')}</p>
                <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#E2E8F0] pt-5">
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">{t('landing.security.specKdf')}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#142B45]">Argon2id</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">{t('landing.security.specCipher')}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#142B45]">AES-256-GCM</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">{t('landing.security.specSplit')}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#142B45]">{t('landing.security.specSplitVal')}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">{t('landing.security.specDb')}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#142B45]">PostgreSQL</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-[#E2E8F0] bg-white py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-[#142B45] text-center">{t('landing.faq.title')}</h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((faq, idx) => (
              <div key={idx} className="rounded-md border border-[#E2E8F0] bg-[#F7F9FB]">
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#142B45]"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform ${
                      openFaq === idx ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="border-t border-[#E2E8F0] bg-white px-5 py-4 text-sm text-[#64748B] leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="border-t border-[#E2E8F0] py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="enterprise-card p-6 sm:p-8">
            <div className="flex items-center gap-2 text-[#142B45]">
              <Mail className="h-5 w-5 text-[#397F78]" />
              <h2 className="text-xl font-bold">{t('landing.contact.title')}</h2>
            </div>
            <p className="mt-1.5 text-sm text-[#64748B]">{t('landing.contact.subtitle')}</p>
            {contactSent ? (
              <div className="mt-5 rounded border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#15803D]">
                {t('landing.contact.sent')}
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.fullName')}</label>
                  <input type="text" required className="enterprise-input" placeholder={t('landing.contact.namePlaceholder')} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('common.email')}</label>
                  <input type="email" required className="enterprise-input" placeholder={t('landing.contact.emailPlaceholder')} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#263445] mb-1">{t('landing.contact.messageLabel')}</label>
                  <textarea rows="3" required className="enterprise-input" placeholder={t('landing.contact.messagePlaceholder')} />
                </div>
                <div className="sm:col-span-2">
                  <button type="submit" className="enterprise-btn-primary">
                    {t('landing.contact.sendBtn')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E2E8F0] bg-[#142B45] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <BrandLogo variant="light" size="sm" showTagline />
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <a href="#features" className="hover:text-white">{t('landing.nav.features')}</a>
              <a href="#how-it-works" className="hover:text-white">{t('landing.nav.howItWorks')}</a>
              <a href="#security" className="hover:text-white">{t('landing.nav.security')}</a>
              <Link to="/login" className="hover:text-white">{t('landing.nav.login')}</Link>
              <Link to="/register" className="hover:text-white">{t('landing.nav.getStarted')}</Link>
              <LanguageSwitcher variant="dark" />
            </div>
          </div>
          <div className="mt-8 border-t border-white/10 pt-6 flex flex-col sm:flex-row justify-between gap-2 text-xs text-slate-400">
            <span>{t('landing.footer.copyright', { year: new Date().getFullYear() })}</span>
            <span className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-[#397F78]" /> {t('landing.footer.architecture')}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
