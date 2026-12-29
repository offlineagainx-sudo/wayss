'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import QuickCenter from '@/components/QuickCenter';

const db = supabase();

export default function ProfilePage() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    if (!db) {
      setSessionReady(true);
      return;
    }

    let active = true;

    db.auth.getSession().then(({ data }: any) => {
      if (!active) return;
      setSession(data.session);
      setSessionReady(true);
    });

    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event: string, nextSession: any) => {
      setSession(nextSession);
      setSessionReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (!db) {
    return <main className="feature-shell wayss-profile-page" />;
  }

  if (!sessionReady) {
    return <main className="feature-shell wayss-profile-page" />;
  }

  if (!session) {
    return (
      <main className="feature-shell wayss-profile-page">
        <section className="feature-content" style={{ minHeight: '70vh', display: 'grid', placeContent: 'center', textAlign: 'center', gap: 12 }}>
          <p>Log in to view your profile.</p>
          <button className="primary" onClick={() => router.push('/')}>Go to WAYSS</button>
        </section>
      </main>
    );
  }

  return (
    <main className="feature-shell wayss-profile-page" aria-label="Profile page">
      <section className="feature-content" style={{ minHeight: '72vh' }} />
      <QuickCenter />
    </main>
  );
}
