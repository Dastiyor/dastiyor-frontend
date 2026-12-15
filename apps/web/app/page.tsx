import type { Metadata } from 'next';
import Hero from '@/components/landing/Hero';
import Categories from '@/components/landing/Categories';
import HowItWorks from '@/components/landing/HowItWorks';
import PopularTasks from '@/components/landing/PopularTasks';
import Features from '@/components/landing/Features';
import CallToAction from '@/components/landing/CallToAction';
import NearbyServices from '@/components/landing/NearbyServices';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Home() {
  return (
    <>
      <Hero />
      <NearbyServices />
      <HowItWorks />
      <Categories />
      <PopularTasks />
      <Features />
      <CallToAction />
    </>
  );
}
