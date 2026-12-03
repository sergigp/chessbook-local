## MODIFIED Requirements

### Requirement: Top bar
The system SHALL show on every screen a top bar with the "chessbook local" logo linking home, a breadcrumb area
that screens fill, main navigation links Practice, Games and Settings, the current one highlighted, and a theme
toggle button after them.

#### Scenario: Navigate to settings
- **WHEN** the user clicks "Settings" in the top bar
- **THEN** `/settings` opens and the Settings link is marked active

#### Scenario: Narrow window
- **WHEN** the window is narrower than 640 px
- **THEN** the wordmark and breadcrumb are hidden

#### Scenario: Toggle in the top bar
- **WHEN** any screen is open with the dark theme
- **THEN** the top bar shows a button named "Switch to light theme"

## ADDED Requirements

### Requirement: Theme applied globally
The system SHALL show the whole app in the dark or the light palette according to the `theme` setting as soon as
it is known or changes, using the dark palette while settings load or when they cannot be loaded. The board
colours are the same in both themes.

#### Scenario: Saved light theme
- **WHEN** the stored `theme` is `light` and the user opens any screen
- **THEN** the app is shown in the light palette and the top bar button is named "Switch to dark theme"

#### Scenario: Settings unavailable
- **WHEN** settings are still loading or failed to load
- **THEN** the app is shown in the dark palette

### Requirement: Switch theme from the top bar
The system SHALL switch to the other theme when the top bar theme toggle is clicked, showing it at once and saving
`theme` through the settings patch; if the save fails the previous theme is restored and an error toast shows the
failure.

#### Scenario: Switch to light
- **WHEN** the dark theme is shown and the user clicks "Switch to light theme"
- **THEN** the app turns light at once, `{"theme": "light"}` is saved and the button reads "Switch to dark theme"
- **AND** after a reload the app is still light

#### Scenario: Save fails
- **WHEN** the user switches the theme and the settings patch fails
- **THEN** the previous theme is shown again and an error toast with the failure message appears
