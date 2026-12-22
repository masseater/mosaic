#!/usr/bin/env node
import { enableCompileCache } from "node:module";

enableCompileCache();

const { runCharacters } = await import("#/characters-command.ts");

runCharacters();
