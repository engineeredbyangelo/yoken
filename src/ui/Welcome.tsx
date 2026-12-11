import { homedir } from "node:os";
import { Box, Text, useStdout } from "ink";
import { COMMANDS } from "../commands.js";
import { GRADIENT, LOGO, LOGO_WIDTH, TAGLINE } from "./logo.js";
import { theme } from "./theme.js";

export interface WelcomeInfo {
  version: string;
  provider: string;
  model: string;
  cwd: string;
  logPath: string;
  yolo: boolean;
  /** True when no API key was found and Yoken started the offline demo. */
  demoFallback: boolean;
}

const STEPS = [
  ["Ask", "describe what you want to build, in plain language"],
  ["Watch", "every tool call, result and token is shown as it happens"],
  ["Decide", "approve or deny anything that edits files or runs commands"],
  ["Inspect", "press ctrl+o anytime to see exactly what the model sees"],
];

/** The first thing a user sees: who we are, how this session is set up, how to start. */
export function Welcome({ info }: { info: WelcomeInfo }) {
  const { stdout } = useStdout();
  const wide = (stdout?.columns ?? 80) >= LOGO_WIDTH + 4;

  return (
    <Box flexDirection="column" paddingX={1} marginBottom={1}>
      <Box flexDirection="column" marginTop={1}>
        {wide ? (
          LOGO.map((line, i) => (
            <Text key={i} color={GRADIENT[i]}>{line}</Text>
          ))
        ) : (
          <Text color={GRADIENT[0]} bold>Y O K E N</Text>
        )}
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text>
          <Text bold>Welcome to Yoken</Text>
          <Text color={theme.muted}>  v{info.version}</Text>
        </Text>
        <Text>{TAGLINE}</Text>
        <Text color={theme.muted}>Nothing is hidden: you see every step the agent takes, so you learn how agents really work.</Text>
      </Box>

      <Box flexDirection="column" alignSelf="flex-start" borderStyle="round" borderColor={theme.muted} paddingX={1} marginTop={1}>
        <Field label="model" value={`${info.provider} / ${info.model}`} />
        <Field label="folder" value={tilde(info.cwd)} />
        <Field
          label="approvals"
          value={info.yolo ? "OFF (--yolo): tools run without asking" : "on: asks before write, edit and bash"}
          color={info.yolo ? theme.error : undefined}
        />
        <Field label="session" value={tilde(info.logPath)} />
      </Box>

      {info.demoFallback && (
        <Box flexDirection="column" alignSelf="flex-start" borderStyle="round" borderColor={theme.tool} paddingX={1} marginTop={1}>
          <Text color={theme.tool} bold>Demo mode</Text>
          <Text>No API key found (looked for ANTHROPIC_API_KEY, OPENAI_API_KEY, OPENROUTER_API_KEY).</Text>
          <Text>You're talking to a scripted, offline model.</Text>
          <Text>Try it out, then connect a real one:</Text>
          <Text color={theme.muted}>  export ANTHROPIC_API_KEY=…</Text>
          <Text color={theme.muted}>  export OPENAI_API_KEY=…</Text>
          <Text color={theme.muted}>  export OPENROUTER_API_KEY=…</Text>
          <Text color={theme.muted}>  yoken -p ollama            (free, local)</Text>
        </Box>
      )}

      <Box flexDirection="column" marginTop={1}>
        <Text bold>Getting started</Text>
        {STEPS.map(([title, text], i) => (
          <Text key={title}>
            <Text color={theme.accent}>  {i + 1}  {title.padEnd(9)}</Text>
            <Text>{text}</Text>
          </Text>
        ))}
      </Box>

      <Box marginTop={1}>
        <Text>
          <Text bold>Commands  </Text>
          {COMMANDS.map((c) => (
            <Text key={c.name} color={theme.accent}>/{c.name}  </Text>
          ))}
          <Text color={theme.muted}>(type / to browse)</Text>
        </Text>
      </Box>
    </Box>
  );
}

function Field({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <Text>
      <Text color={theme.muted}>{label.padEnd(10)}</Text>
      <Text color={color}>{value}</Text>
    </Text>
  );
}

const tilde = (p: string) => p.replace(homedir(), "~");
