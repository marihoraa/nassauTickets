import React from 'react';
import { StyleSheet, View } from 'react-native';

export function ClinicalCross({ size = 28, bg = '#0E6B73', color = '#FFFFFF' }) {
  const barLong = Math.round(size * 0.56);
  const barThick = Math.max(3, Math.round(size * 0.19));

  return (
    <View
      style={[
        styles.box,
        {
          width: size,
          height: size,
          borderRadius: 6,
          backgroundColor: bg,
        },
      ]}
      accessible={false}
    >
      <View
        style={{
          position: 'absolute',
          width: barLong,
          height: barThick,
          backgroundColor: color,
          borderRadius: 1,
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: barThick,
          height: barLong,
          backgroundColor: color,
          borderRadius: 1,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
