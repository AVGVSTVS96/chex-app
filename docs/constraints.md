# Duo layout

- Move a SwiftUI `Host` through layout or inside SwiftUI. A React Native transform on it or its parent leaves accessibility and XCUITest targeting the old position.
- Avoid measuring a child to set the width its parent gives it. That loop made the Settings sheet open at a different width each time.
- Use the [camera sheet’s own safe area](../src/components/media/add-media.tsx) for controls. On the rotated cover screen the camera cutout can hide a button.

## When updating [`@expo/ui`](../patches/@expo+ui+58.0.27.patch)

- In the left window of Split View, check that Tasks rows align with the title. Only a real Duo can show the extra 84 pt inset. Our simulation resizes just the React Native view.
- Rotate the Duo and watch for a pause. Expo’s percentage sizing made rows and columns measure each child repeatedly, blocking the main thread.
