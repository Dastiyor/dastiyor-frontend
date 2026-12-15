import { NextResponse } from 'next/server';
import { DEFAULT_CITY, nearbyServices } from '@/lib/service-board';

// GET - up to 10 cards for the home screen; guests get Dushanbe
export async function GET(request: Request) {
    try {
        const city = new URL(request.url).searchParams.get('city')?.trim().slice(0, 100) || DEFAULT_CITY;
        return NextResponse.json({ items: await nearbyServices(city) });
    } catch (error) {
        console.error('Nearby Services Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
