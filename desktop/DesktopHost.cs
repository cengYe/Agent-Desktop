using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgentDesktopHost {
  class HostForm : Form {
    [DllImport("user32.dll")]
    static extern bool ReleaseCapture();
    [DllImport("user32.dll")]
    static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

    const int WM_NCCALCSIZE = 0x0083;
    const int WM_NCHITTEST = 0x0084;
    const int WM_NCLBUTTONDOWN = 0x00A1;
    const int HTCAPTION = 2;

    public HostForm() {
      FormBorderStyle = FormBorderStyle.None;
      Padding = new Padding(4);
    }

    protected override CreateParams CreateParams {
      get {
        CreateParams cp = base.CreateParams;
        cp.Style |= 0x00040000 | 0x00020000 | 0x00010000 | 0x00080000;
        return cp;
      }
    }

    public void ConstrainTo(Rectangle area) {
      MaximizedBounds = area;
    }

    public void StartWindowDrag() {
      ReleaseCapture();
      SendMessage(Handle, WM_NCLBUTTONDOWN, (IntPtr)HTCAPTION, IntPtr.Zero);
    }

    protected override void WndProc(ref Message m) {
      if (m.Msg == WM_NCCALCSIZE && m.WParam != IntPtr.Zero) {
        m.Result = IntPtr.Zero;
        return;
      }
      if (m.Msg == WM_NCHITTEST) {
        base.WndProc(ref m);
        if ((int)m.Result == 1) {
          long lp = m.LParam.ToInt64();
          int sx = (short)(lp & 0xFFFF);
          int sy = (short)((lp >> 16) & 0xFFFF);
          Point p = PointToClient(new Point(sx, sy));
          const int b = 6;
          bool left = p.X < b;
          bool right = p.X >= ClientSize.Width - b;
          bool top = p.Y < b;
          bool bottom = p.Y >= ClientSize.Height - b;
          if (top && left) m.Result = (IntPtr)13;
          else if (top && right) m.Result = (IntPtr)14;
          else if (bottom && left) m.Result = (IntPtr)16;
          else if (bottom && right) m.Result = (IntPtr)17;
          else if (left) m.Result = (IntPtr)10;
          else if (right) m.Result = (IntPtr)11;
          else if (top) m.Result = (IntPtr)12;
          else if (bottom) m.Result = (IntPtr)15;
        }
        return;
      }
      base.WndProc(ref m);
    }
  }

  static class Program {
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    static readonly Color LightCaption = Color.FromArgb(255, 255, 255);
    static readonly Color LightText = Color.FromArgb(31, 31, 30);
    static readonly Color DarkCaption = Color.FromArgb(238, 237, 233);
    static readonly Color DarkText = Color.FromArgb(31, 30, 26);

    static HostForm form;
    static WebView2 webView;
    static string targetUrl = "http://127.0.0.1:7481/";

    [STAThread]
    static void Main(string[] args) {
      foreach (var a in args) {
        if (a.StartsWith("http://") || a.StartsWith("https://")) targetUrl = a;
      }
      Application.EnableVisualStyles();
      Application.SetCompatibleTextRenderingDefault(false);
      form = new HostForm();
      form.Text = "Agent Desktop";
      var workArea = Screen.PrimaryScreen.WorkingArea;
      int formWidth = Math.Min(1440, (int)(workArea.Width * 0.92));
      int formHeight = Math.Min(930, (int)(workArea.Height * 0.92));
      form.Size = new Size(formWidth, formHeight);
      form.MinimumSize = new Size(860, 560);
      form.StartPosition = FormStartPosition.CenterScreen;
      form.ConstrainTo(workArea);
      form.BackColor = LightCaption;
      string iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "favicon.ico");
      if (File.Exists(iconPath)) {
        try { form.Icon = new Icon(iconPath); } catch {}
      }
      webView = new WebView2();
      webView.Dock = DockStyle.Fill;
      form.Controls.Add(webView);
      form.Load += OnLoad;
      form.Shown += OnShown;
      form.Resize += OnResize;
      Application.Run(form);
    }

    static void OnShown(object sender, EventArgs e) {
      if (form != null && form.WindowState != FormWindowState.Normal) {
        form.WindowState = FormWindowState.Normal;
      }
    }

    static async void OnLoad(object sender, EventArgs e) {
      ApplyTheme(false);
      string dataFolder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "AgentDesktop",
        "WebView2");
      Directory.CreateDirectory(dataFolder);
      try {
        var env = await CoreWebView2Environment.CreateAsync(null, dataFolder);
        await webView.EnsureCoreWebView2Async(env);
        var core = webView.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.WebMessageReceived += OnWebMessage;
        core.NewWindowRequested += OnNewWindow;
        core.Navigate(targetUrl);
      } catch (Exception ex) {
        MessageBox.Show(
          "无法启动内嵌界面，请确认已安装 Microsoft Edge WebView2 Runtime。\n\n" + ex.Message,
          "Agent-Desktop");
        form.Close();
      }
    }

    static void OnResize(object sender, EventArgs e) {
      if (form == null) return;
      bool maximized = form.WindowState == FormWindowState.Maximized;
      Padding target = maximized ? new Padding(0) : new Padding(4);
      if (form.Padding != target) form.Padding = target;
      PostWindowState();
    }

    static string JsonField(string text, string key) {
      string marker = "\"" + key + "\":\"";
      int i = text.IndexOf(marker, StringComparison.Ordinal);
      if (i < 0) return "";
      int start = i + marker.Length;
      int end = text.IndexOf('"', start);
      if (end < 0) return "";
      return text.Substring(start, end - start);
    }

    static void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
      try {
        string text = e.TryGetWebMessageAsString();
        if (text == null) return;
        string type = JsonField(text, "type");
        if (type == "theme") {
          bool dark = JsonField(text, "theme") == "dark";
          form.BeginInvoke((Action)(() => ApplyTheme(dark)));
        } else if (type == "window") {
          string action = JsonField(text, "action");
          form.BeginInvoke((Action)(() => HandleWindowAction(action)));
        }
      } catch {}
    }

    static void HandleWindowAction(string action) {
      if (form == null) return;
      if (action == "drag") {
        form.StartWindowDrag();
      } else if (action == "minimize") {
        form.WindowState = FormWindowState.Minimized;
      } else if (action == "maximize") {
        if (form.WindowState == FormWindowState.Maximized) form.WindowState = FormWindowState.Normal;
        else form.WindowState = FormWindowState.Maximized;
        PostWindowState();
      } else if (action == "close") {
        form.Close();
      }
    }

    static void PostWindowState() {
      try {
        if (webView == null || webView.CoreWebView2 == null) return;
        bool maximized = form.WindowState == FormWindowState.Maximized;
        webView.CoreWebView2.PostWebMessageAsJson("{\"type\":\"window-state\",\"maximized\":" + (maximized ? "true" : "false") + "}");
      } catch {}
    }

    static void OnNewWindow(object sender, CoreWebView2NewWindowRequestedEventArgs e) {
      e.Handled = true;
      try {
        Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true });
      } catch {}
    }

    static int ColorRef(Color c) {
      return c.R | (c.G << 8) | (c.B << 16);
    }

    static void ApplyTheme(bool dark) {
      if (form == null || form.Handle == IntPtr.Zero) return;
      int caption = ColorRef(dark ? DarkCaption : LightCaption);
      int text = ColorRef(dark ? DarkText : LightText);
      int mode = 0;
      DwmSetWindowAttribute(form.Handle, 20, ref mode, 4);
      DwmSetWindowAttribute(form.Handle, 34, ref caption, 4);
      DwmSetWindowAttribute(form.Handle, 35, ref caption, 4);
      DwmSetWindowAttribute(form.Handle, 36, ref text, 4);
      form.BackColor = dark ? DarkCaption : LightCaption;
    }
  }
}
