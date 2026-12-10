import { StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return <Text style={[{ color: theme[themeColor ?? 'text'] }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: {
    fontFamily: Fonts.light,
    fontSize: 14,
    lineHeight: 20,
  },
  smallBold: {
    fontFamily: Fonts.black,
    fontSize: 14,
    lineHeight: 20,
  },
  default: {
    fontFamily: Fonts.light,
    fontSize: 16,
    lineHeight: 23,
  },
  title: {
    fontFamily: Fonts.black,
    fontSize: 36,
    lineHeight: 42,
  },
  subtitle: {
    fontFamily: Fonts.black,
    fontSize: 24,
    lineHeight: 30,
  },
  link: {
    fontFamily: Fonts.light,
    lineHeight: 30,
    fontSize: 14,
    textDecorationLine: 'underline',
  },
  linkPrimary: {
    fontFamily: Fonts.black,
    lineHeight: 30,
    fontSize: 14,
  },
  code: {
    fontFamily: Fonts.mono,
    fontSize: 12,
  },
});
