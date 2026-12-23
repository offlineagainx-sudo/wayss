import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get('url');
  if (!url || !/^https:\/\/open\.spotify\.com\/(track|album|playlist)\//i.test(url)) {
    return NextResponse.json({ error: 'A valid Spotify track, album or playlist URL is required.' }, { status: 400 });
  }

  try {
    const response = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, {
      next: { revalidate: 3600 },
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return NextResponse.json({ error: 'Spotify artwork is not available for this link.' }, { status: response.status });
    }
    const data = await response.json();
    return NextResponse.json({
      title: typeof data.title === 'string' ? data.title : '',
      thumbnail_url: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : '',
      provider_name: typeof data.provider_name === 'string' ? data.provider_name : 'Spotify',
    }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
  } catch {
    return NextResponse.json({ error: 'Could not load Spotify artwork right now.' }, { status: 502 });
  }
}
