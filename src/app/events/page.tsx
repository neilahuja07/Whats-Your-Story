import type { Metadata } from "next";
import Image from "next/image";
import { Linkedin, ArrowUpRight } from "lucide-react";
import {
  Container,
  WideContainer,
  Eyebrow,
  GoldRule,
} from "@/components/ui/Layout";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/motion/Reveal";
import { BackToTop } from "@/components/motion/BackToTop";
import { RichText } from "@/components/RichText";
import { init } from "@/lib/bootstrap";
import { listPublishedEvents } from "@/lib/repositories/events";

export const metadata: Metadata = {
  title: "Events",
  description:
    "Explore gatherings, conversations, and community events hosted by What's Your Story.",
  alternates: { canonical: "/events" },
};

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  init();
  const events = await listPublishedEvents();

  return (
    <>
      {/* Header */}
      <section className="relative overflow-hidden border-b border-line bg-beige/30">
        <Container className="py-16 md:py-24">
          <Eyebrow>Events</Eyebrow>
          <h1 className="anim-in anim-fade-up mt-4 max-w-3xl font-serif text-display-sm text-charcoal">
            Gatherings &amp; Conversations
          </h1>
          <span
            aria-hidden="true"
            className="rule-gold anim-in anim-rule-in mt-7"
            style={{ animationDelay: "160ms" }}
          />
          <p
            className="anim-in anim-fade-up mt-7 max-w-2xl text-[1.05rem] leading-relaxed text-muted"
            style={{ animationDelay: "240ms" }}
          >
            Moments where our community comes together — to listen, reflect, and
            share the experiences that shape who we are.
          </p>
        </Container>
      </section>

      {events.length === 0 ? (
        /* ---------------- EMPTY STATE ---------------- */
        <section className="py-20 md:py-24">
          <Container>
            <Reveal className="mx-auto max-w-2xl text-center">
              <Eyebrow className="mb-5">Coming soon</Eyebrow>
              <h2 className="font-serif text-h2 text-charcoal">
                Upcoming events will be shared here.
              </h2>
              <span aria-hidden="true" className="rule-gold mx-auto mt-6" />
              <p className="mx-auto mt-6 max-w-lg text-[1.02rem] leading-relaxed text-muted">
                We are curating our next gatherings and community sessions.
                Check back soon to see highlights and upcoming invitations.
              </p>
            </Reveal>
          </Container>
        </section>
      ) : (
        /* ---------------- EVENTS LIST ---------------- */
        <section className="py-16 md:py-24">
          <WideContainer>
            <div className="space-y-12 md:space-y-16">
              {events.map((ev, i) => {
                const images = [
                  ev.image1Url
                    ? {
                        url: ev.image1Url,
                        alt: ev.image1Alt || `${ev.title} — photograph 1`,
                      }
                    : null,
                  ev.image2Url
                    ? {
                        url: ev.image2Url,
                        alt: ev.image2Alt || `${ev.title} — photograph 2`,
                      }
                    : null,
                ].filter((img): img is { url: string; alt: string } =>
                  Boolean(img),
                );

                return (
                  <Reveal key={ev.id} delay={(i % 3) * 80}>
                    <article className="border border-line bg-paper p-6 transition-colors duration-500 hover:border-gold/50 md:p-10">
                      {/* Event images (1 or 2) */}
                      {images.length > 0 && (
                        <div
                          className={`mb-8 grid gap-5 ${
                            images.length === 2
                              ? "sm:grid-cols-2"
                              : "grid-cols-1"
                          }`}
                        >
                          {images.map((img, idx) => (
                            <div
                              key={`${ev.id}-img-${idx}`}
                              className="group relative aspect-[16/10] w-full overflow-hidden border border-line/70 bg-beige"
                            >
                              <Image
                                src={img.url}
                                alt={img.alt}
                                fill
                                sizes={
                                  images.length === 2
                                    ? "(max-width: 640px) 100vw, 50vw"
                                    : "(max-width: 1024px) 100vw, 1100px"
                                }
                                className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
                                loading={i === 0 ? "eager" : "lazy"}
                                unoptimized
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Event title & description */}
                      <div className="max-w-3xl">
                        <p className="font-sans text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-gold-deep">
                          Event {String(i + 1).padStart(2, "0")}
                        </p>
                        <h2 className="mt-2 font-serif text-h2 text-charcoal">
                          {ev.title}
                        </h2>
                        <span
                          aria-hidden="true"
                          className="rule-gold mt-5 block"
                        />

                        {ev.description && (
                          <div className="mt-6">
                            <RichText
                              html={ev.description}
                              className="space-y-4 text-[1rem] leading-[1.8] text-charcoal-soft"
                            />
                          </div>
                        )}

                        {ev.linkedinUrl && (
                          <div className="mt-8">
                            <a
                              href={ev.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2.5 border border-charcoal bg-charcoal px-6 py-3 font-sans text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ivory transition-colors duration-300 hover:border-gold-deep hover:bg-gold-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
                            >
                              <Linkedin
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                              View Event on LinkedIn
                              <ArrowUpRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </a>
                          </div>
                        )}
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </WideContainer>
        </section>
      )}

      {/* Share Your Story CTA */}
      <section className="border-t border-line bg-beige/30 py-16 md:py-24">
        <Container>
          <Reveal className="mx-auto max-w-2xl text-center">
            <GoldRule className="mx-auto mb-6" />
            <h2 className="font-serif text-h2 text-charcoal">
              Have a Story Worth Sharing?
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-[1.02rem] leading-relaxed text-muted">
              Become part of the What&apos;s Your Story community — every
              personal journey has the power to inspire, comfort, and connect
              with someone else.
            </p>
            <div className="mt-9 flex justify-center">
              <ButtonLink href="/share" size="lg">
                Share Your Story
              </ButtonLink>
            </div>
          </Reveal>
        </Container>
      </section>

      <BackToTop />
    </>
  );
}
