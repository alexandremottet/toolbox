#!/usr/bin/env node
import { createApp } from "./app";

createApp()
	.run(process.argv.slice(2))
	.then((code) => {
		process.exitCode = code;
	});
