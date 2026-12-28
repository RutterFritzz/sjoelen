import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import ui from './ui.module.css';

interface Props {
  title: string;
  /** Where the back link goes; leave out on the home screen. */
  back?: { to: string; label: string };
  children: ReactNode;
}

export function Screen({ title, back, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = back ? `${title} – Sjoelen` : title;
  }, [title, back]);

  // Moves screen readers and the scroll position to the top of each new screen.
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className={ui.screen}>
      {back && (
        <Link className={ui.back} to={back.to}>
          <span aria-hidden="true">←</span> {back.label}
        </Link>
      )}
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </main>
  );
}
