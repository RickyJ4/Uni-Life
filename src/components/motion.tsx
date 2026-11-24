import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';

const native = Platform.OS !== 'web';

/** Drops in from above, settles, then bobs gently. V2 keeps the settle tilt under 2°. */
export function Pop({ children, delay = 0, tilt = 0, float = true, style }: { children: ReactNode; delay?: number; tilt?: number; float?: boolean; style?: StyleProp<ViewStyle> }) {
  const enter = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const rest = Math.max(-2, Math.min(2, tilt));

  useEffect(() => {
    const drop = Animated.spring(enter, { toValue: 1, delay, friction: 7, tension: 70, useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 2200 + (delay % 700), easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(bob, { toValue: 0, duration: 2200 + (delay % 700), easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    drop.start(() => { if (float) loop.start(); });
    return () => { drop.stop(); loop.stop(); };
  }, []);

  return (
    <Animated.View style={[style, {
      opacity: enter,
      transform: [
        { translateY: Animated.add(enter.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }), bob.interpolate({ inputRange: [0, 1], outputRange: [0, -4] })) },
        { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
        { rotate: enter.interpolate({ inputRange: [0, 1], outputRange: [`${rest - 8}deg`, `${rest}deg`] }) },
      ],
    }]}>
      {children}
    </Animated.View>
  );
}

/** Slides up from below and fades in. */
export function Rise({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, delay, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: native });
    a.start();
    return () => a.stop();
  }, []);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
