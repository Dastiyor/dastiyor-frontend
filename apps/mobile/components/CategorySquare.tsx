import { View, Image, type ViewStyle, type ImageStyle } from 'react-native';
import { Icon } from '@/components/Icon';
import { CATEGORY_ICONS } from '@/lib/categoryIcons';
import { useTheme } from '@/contexts/ThemeContext';

/** A service's cover: its first photo, or its category icon on a tinted square. */
export function CategorySquare({ category, image, style, iconSize = 28 }: {
  category: string | null;
  image?: string | null;
  style: ViewStyle & ImageStyle;
  iconSize?: number;
}) {
  const { colors } = useTheme();
  if (image) return <Image source={{ uri: image }} style={style} />;
  return (
    <View style={[{ backgroundColor: colors.iconBg, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Icon name={CATEGORY_ICONS[category ?? ''] ?? 'briefcase-outline'} size={iconSize} color={colors.accent} />
    </View>
  );
}
