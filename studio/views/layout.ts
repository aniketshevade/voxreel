export function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} — voxreel studio</title>
  <script src="/static/htmx.min.js"></script>
  <link rel="stylesheet" href="/static/styles.css" />
</head>
<body>
  <header>
    <nav>
      <a href="/" class="logo">voxreel studio</a>
      <div class="nav-links">
        <a href="/">Scripts</a>
        <a href="/build">+ Build</a>
        <a href="/new">Raw editor</a>
        <a href="/voice">Voice</a>
        <a href="/setup">Setup</a>
      </div>
    </nav>
  </header>
  <main>${body}</main>
</body>
</html>`;
}
