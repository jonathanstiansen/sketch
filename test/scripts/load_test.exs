defmodule Sketch.Scripts.LoadTest do
  use ExUnit.Case, async: true

  @tag :tmp_dir
  test "invalid load parameters fail before truncating previous results", %{tmp_dir: dir} do
    output = Path.join(dir, "results.jsonl")
    File.write!(output, "previous run")

    for option <-
          ~w(--join-concurrency=0 --users-per-board=1.5 --steps=5,0 --cursor-hz=NaN --seconds=-1 --scenario=typo) do
      assert {message, 1} =
               System.cmd("node", ["tools/load/load.ts", option, "--out", output],
                 stderr_to_stdout: true
               )

      assert message =~ hd(String.split(option, "="))
      assert File.read!(output) == "previous run"
    end
  end
end
