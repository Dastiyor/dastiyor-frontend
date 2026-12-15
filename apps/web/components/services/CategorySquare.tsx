import { categoryIcon } from '@/lib/category-icons';

/** A service's cover: its first photo, or its category icon on a tinted square. */
export default function CategorySquare({ category, image, size = 72, radius = 12 }: {
    category: string;
    image?: string;
    size?: number | string;
    radius?: number;
}) {
    const { icon: Icon, tint, color } = categoryIcon(category);
    const box: React.CSSProperties = { width: size, height: size, borderRadius: radius, flexShrink: 0 };
    if (image) return <img src={image} alt="" style={{ ...box, objectFit: 'cover' }} />;
    return (
        <span aria-hidden="true" style={{ ...box, background: tint, color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={28} />
        </span>
    );
}
