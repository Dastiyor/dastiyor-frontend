import { prisma } from '@/lib/prisma';
import { verifyJWT } from '@/lib/auth';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { User, Mail, Phone, MapPin, Star, Calendar, Edit, Briefcase } from 'lucide-react';
import { getServerTranslation } from '@/lib/i18n/server';
import SwitchRoleLink from '@/components/SwitchRoleLink';
import ReviewList from '@/components/reviews/ReviewList';
import TaskAlertsSettings from '@/components/provider/TaskAlertsSettings';
import PlanSummary from '@/components/provider/PlanSummary';
import { alertPlan } from '@/lib/task-alerts';

export default async function ProfilePage() {
    const { t, locale } = await getServerTranslation();
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;

    if (!token) {
        redirect('/login');
    }

    const payload = await verifyJWT(token);
    if (!payload || !payload.id) {
        redirect('/login');
    }

    const user = await prisma.user.findUnique({
        where: { id: payload.id as string },
        include: {
            subscription: true
        }
    });

    if (!user || user.role !== 'PROVIDER') {
        redirect('/access-denied');
    }

    // Get stats
    const [reviews, completedTasks, activeTasks] = await Promise.all([
        prisma.review.findMany({
            where: { reviewedId: user.id, hidden: false },
            orderBy: { createdAt: 'desc' },
            include: {
                reviewer: { select: { id: true, fullName: true } },
                task: { select: { id: true, title: true, category: true } },
            },
        }),
        prisma.task.count({
            where: { assignedUserId: user.id, status: 'COMPLETED' }
        }),
        prisma.task.count({
            where: { assignedUserId: user.id, status: 'IN_PROGRESS' }
        })
    ]);

    const totalRating = reviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = reviews.length > 0 ? (totalRating / reviews.length).toFixed(1) : '0.0';
    const breakdown: Record<number, number> = {
        5: reviews.filter(r => r.rating === 5).length,
        4: reviews.filter(r => r.rating === 4).length,
        3: reviews.filter(r => r.rating === 3).length,
        2: reviews.filter(r => r.rating === 2).length,
        1: reviews.filter(r => r.rating === 1).length,
    };

    const accentColor = 'var(--primary)';
    const dateLocale = locale === 'tj' ? 'tg-TJ' : 'ru-RU';

    return (
        <>
            {/* Page Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                <div>
                    <h1 style={{ fontSize: '1.5rem', fontWeight: '700', color: '#1E293B', marginBottom: '6px' }}>
                        {t('profile.myProfile')}
                    </h1>
                    <p style={{ color: '#64748B', fontSize: '0.9rem' }}>
                        {t('profile.manageInfo')}
                    </p>
                </div>
                <Link
                    href="/provider/profile/edit"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '10px 16px',
                        backgroundColor: accentColor,
                        color: 'white',
                        borderRadius: '8px',
                        textDecoration: 'none',
                        fontSize: '0.85rem',
                        fontWeight: '600'
                    }}
                >
                    <Edit size={16} />
                    {t('profile.editProfile')}
                </Link>
            </div>

            {/* Profile Card */}
            <div style={{ backgroundColor: 'white', padding: '24px', borderRadius: '16px', border: '1px solid #E2E8F0', marginBottom: '24px' }}>
                <div style={{ display: 'flex', gap: '24px', alignItems: 'start' }}>
                    {/* Avatar */}
                    <div style={{
                        width: '100px',
                        height: '100px',
                        borderRadius: '50%',
                        backgroundColor: accentColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontWeight: '700',
                        fontSize: '2.5rem',
                        flexShrink: 0
                    }}>
                        {user.fullName.charAt(0).toUpperCase()}
                    </div>

                    {/* Info */}
                    <div style={{ flex: 1 }}>
                        <h2 style={{ fontSize: '1.5rem', fontWeight: '700', color: '#1E293B', marginBottom: '4px' }}>
                            {user.fullName}
                        </h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '16px' }}>
                            <Star size={16} color="#F59E0B" fill="#F59E0B" />
                            <span style={{ fontWeight: '600', color: '#1E293B' }}>{averageRating}</span>
                            <span style={{ color: '#64748B', fontSize: '0.85rem' }}>({t('profile.reviewsCount', { count: reviews.length })})</span>
                        </div>

                        <div className="prov-contact-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#475569', fontSize: '0.9rem' }}>
                                <Mail size={16} color="#64748B" />
                                {user.email}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#475569', fontSize: '0.9rem' }}>
                                <Phone size={16} color="#64748B" />
                                {user.phone}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#475569', fontSize: '0.9rem' }}>
                                <Calendar size={16} color="#64748B" />
                                {t('profile.memberSinceLabel')} {new Date(user.createdAt).toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <PlanSummary subscription={user.subscription} t={t} />

            {/* New-task alerts */}
            <TaskAlertsSettings initialEnabled={user.taskAlertsEnabled} plan={alertPlan(user.subscription) ?? 'free'} />

            {/* Stats */}
            <div className="prov-profile-stats" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
                <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #E2E8F0', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: '700', color: '#1E293B', marginBottom: '4px' }}>{completedTasks}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748B' }}>{t('provider.completedTasks')}</div>
                </div>
                <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #E2E8F0', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: '700', color: accentColor, marginBottom: '4px' }}>{activeTasks}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748B' }}>{t('provider.activeTasks')}</div>
                </div>
                <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #E2E8F0', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: '700', color: '#F59E0B', marginBottom: '4px' }}>{averageRating}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748B' }}>{t('provider.rating')}</div>
                </div>
                <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #E2E8F0', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: '700', color: '#1E293B', marginBottom: '4px' }}>{reviews.length}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748B' }}>{t('common.reviews')}</div>
                </div>
            </div>

            {/* Bio */}
            {user.bio && (
                <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '16px', border: '1px solid #E2E8F0', marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: '700', color: '#1E293B', marginBottom: '12px' }}>{t('profile.aboutMe')}</h3>
                    <p style={{ color: '#475569', lineHeight: '1.6', fontSize: '0.9rem' }}>{user.bio}</p>
                </div>
            )}

            {/* Skills */}
            {user.skills && Array.isArray(user.skills) && user.skills.length > 0 && (
                <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '16px', border: '1px solid #E2E8F0' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: '700', color: '#1E293B', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Briefcase size={18} />
                        {t('profile.skills')}
                    </h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {user.skills.map((skill: string, index: number) => (
                            <span
                                key={index}
                                style={{
                                    padding: '6px 12px',
                                    backgroundColor: '#F1F5F9',
                                    color: '#475569',
                                    borderRadius: '6px',
                                    fontSize: '0.85rem',
                                    fontWeight: '500'
                                }}
                            >
                                {skill}
                            </span>
                        ))}
                    </div>
                </div>
            )}
            {/* Reviews -- the rating counter alone gave no way to read what
                customers actually wrote. */}
            <div style={{ marginTop: '24px' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', color: '#1E293B', marginBottom: '16px' }}>
                    {t('reviews_page.reviewsTitle')} ({reviews.length})
                </h3>
                <ReviewList
                    reviews={reviews}
                    stats={{ totalReviews: reviews.length, averageRating: Number(averageRating), breakdown }}
                />
            </div>

            <SwitchRoleLink label={t('switchRole.linkLabel')} hint={t('switchRole.linkHint')} />

            <style>{`
                @media (max-width: 640px) {
                    .prov-profile-stats { grid-template-columns: repeat(2, 1fr) !important; }
                }
                @media (max-width: 400px) { .prov-contact-grid { grid-template-columns: 1fr !important; } }
            `}</style>
        </>
    );
}
