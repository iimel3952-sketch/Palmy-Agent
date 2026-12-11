import { HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  lineLimit,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

// Palmy Agent iPhone home-screen widget (WidgetKit via expo-widgets).
//
// The layout function below is marked with the 'widget' directive: it is
// compiled into the widget extension and runs in an isolated runtime, so it
// can only use @expo/ui/swift-ui components/modifiers and values declared
// inside the function (or passed in through props). No hooks, no fetch, no
// app state, no secrets — the app pushes a plain snapshot (status + last
// chat title) with updateSnapshot, see lib/widget.ts.
//
// Quick actions are SwiftUI Links to palmy-agent:// deep links, handled in
// App.tsx. Tapping anywhere else on the widget opens a new Palmy chat
// (widgetURL on the root view; iOS allows one widgetURL per widget).
//
// This does NOT run in Expo Go — widgets need a development/production
// (EAS) build. See README "iPhone home-screen widget".

export type PalmyAgentWidgetProps = {
  // Short status line, e.g. "Palmy is live · GitHub signed in".
  status: string;
  // Title of the most recent chat thread (first user message), or ''.
  lastChatTitle: string;
  // Mode of that thread: Palmy / WhatsApp / ChatGPT / Grok / Gemini, or ''.
  lastChatMode: string;
  // Human label for when the snapshot was pushed, e.g. "Updated 6:47 PM".
  updatedLabel: string;
};

const PalmyAgentWidgetLayout = (
  props: PalmyAgentWidgetProps,
  environment: WidgetEnvironment,
) => {
  'widget';

  const family = environment.widgetFamily ?? 'systemMedium';
  const isSmall = family === 'systemSmall';
  const lastChat = props.lastChatTitle
    ? `${props.lastChatMode ? `${props.lastChatMode} · ` : ''}${props.lastChatTitle}`
    : 'No chats yet — tap New chat to start.';

  const action = (label: string, destination: string) => (
    <Link key={destination} destination={destination}>
      <Text
        modifiers={[
          font({ size: isSmall ? 12 : 13, weight: 'semibold' }),
          foregroundStyle('#ffffff'),
          padding({ horizontal: 10, vertical: 7 }),
          background('#262626'),
          cornerRadius(10),
          lineLimit(1),
        ]}
      >
        {label}
      </Text>
    </Link>
  );

  return (
    <VStack
      alignment="leading"
      spacing={isSmall ? 6 : 8}
      modifiers={[
        containerBackground('#0d0d0d', 'widget'),
        widgetURL('palmy-agent://chat/new?mode=Palmy'),
        padding({ all: isSmall ? 12 : 14 }),
      ]}
    >
      <HStack spacing={6}>
        <Text
          modifiers={[
            font({ size: isSmall ? 15 : 17, weight: 'bold' }),
            foregroundStyle('#ffffff'),
            lineLimit(1),
          ]}
        >
          Palmy Agent
        </Text>
        <Spacer />
        {!isSmall && props.updatedLabel ? (
          <Text
            modifiers={[
              font({ size: 11 }),
              foregroundStyle('#8e8e8e'),
              lineLimit(1),
            ]}
          >
            {props.updatedLabel}
          </Text>
        ) : null}
      </HStack>

      <Text
        modifiers={[
          font({ size: isSmall ? 11 : 12 }),
          foregroundStyle('#a3a3a3'),
          lineLimit(isSmall ? 2 : 1),
        ]}
      >
        {props.status}
      </Text>

      {!isSmall && (
        <Text
          modifiers={[
            font({ size: 12 }),
            foregroundStyle('#d4d4d4'),
            lineLimit(family === 'systemLarge' ? 3 : 1),
          ]}
        >
          {`Last chat: ${lastChat}`}
        </Text>
      )}

      <Spacer />

      {isSmall ? (
        <VStack alignment="leading" spacing={6}>
          {action('✎ New chat', 'palmy-agent://chat/new?mode=Palmy')}
          {action('GitHub', 'palmy-agent://github')}
        </VStack>
      ) : (
        <VStack alignment="leading" spacing={6}>
          <HStack spacing={6}>
            {action('✎ New chat', 'palmy-agent://chat/new?mode=Palmy')}
            {action('Palmy', 'palmy-agent://chat?mode=Palmy')}
            {action('WhatsApp', 'palmy-agent://chat?mode=WhatsApp')}
          </HStack>
          <HStack spacing={6}>
            {action('ChatGPT', 'palmy-agent://chat?mode=ChatGPT')}
            {action('Grok', 'palmy-agent://chat?mode=Grok')}
            {action('GitHub', 'palmy-agent://github')}
          </HStack>
        </VStack>
      )}
    </VStack>
  );
};

// Name must match widgets[].name in app.json. Third argument = what the
// widget shows before the app has pushed its first snapshot.
export default createWidget('PalmyAgentWidget', PalmyAgentWidgetLayout, {
  status: 'Open Palmy Agent once to load your status.',
  lastChatTitle: '',
  lastChatMode: '',
  updatedLabel: '',
});
