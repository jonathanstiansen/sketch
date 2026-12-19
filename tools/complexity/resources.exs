resources =
  for module <- Application.spec(:sketch, :modules), Ash.Resource.Info.resource?(module) do
    %{
      name: inspect(module),
      file: module.__info__(:compile)[:source] |> to_string() |> Path.relative_to_cwd(),
      attributes: length(Ash.Resource.Info.attributes(module)),
      actions: length(Ash.Resource.Info.actions(module))
    }
  end

IO.puts(JSON.encode!(resources))
