import { execFileSync } from "node:child_process"
import { languages, measureRoots, stats } from "./measure.ts"

interface Resource {
  name: string
  file: string
  attributes: number
  actions: number
}

const root = process.cwd()
const measured = measureRoots([root]).get(root)
if (!measured) throw new Error("Missing working tree measurements")

const output = execFileSync("mix", ["run", "--no-start", "tools/complexity/resources.exs"], { encoding: "utf8" })
const resources: Resource[] = JSON.parse(output.trim().split("\n").at(-1) ?? "")
if (!resources.length) throw new Error("No Ash resources found")

console.table(resources.map(({ name, file, attributes, actions }) => {
  const functions = measured.Elixir.filter((fn) => fn.file === file)
  const scores = functions.length ? stats("Elixir", functions) : { functions: 0, mean: null, p90: null, max: null, overLimit: 0 }
  return { name, attributes, actions, ...scores }
}))

console.table(languages.map((language) => ({ language, ...stats(language, measured[language]) })))
