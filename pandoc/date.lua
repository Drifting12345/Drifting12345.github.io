function Meta(m)
  if m.date == nil then
    m.date = os.date("%d %B %Y"):gsub("^0", "")
    return m
  end
end
