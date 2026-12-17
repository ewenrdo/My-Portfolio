import { NextResponse } from 'next/server';

export function middleware(request) {
    if (request.headers.get('host')?.split(':')[0].toLowerCase() !== 'timetable.ewenrdo.fr') {
        return NextResponse.next();
    }

    if (request.nextUrl.pathname.startsWith('/mocks/ics/') || request.nextUrl.pathname.startsWith('/api/')) {
        return NextResponse.next();
    }

    const url = request.nextUrl.clone();
    url.pathname = '/timetable';
    return NextResponse.rewrite(url);
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
