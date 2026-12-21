#!/usr/bin/env node
import { enableCompileCache } from "node:module";

enableCompileCache();

const { runItems } = await import("#/items-command.ts");

runItems();
