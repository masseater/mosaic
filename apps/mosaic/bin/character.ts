#!/usr/bin/env node
import { enableCompileCache } from "node:module";

enableCompileCache();

const { runCharacter } = await import("#/character-command.ts");

runCharacter();
