// "DM Companion.exe": starts the program without a terminal, and shows a message if it can't start.
// Built with the compiler that comes with Windows, so keep to C# 5.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("DM Companion")]
[assembly: AssemblyProduct("DM Companion")]

static class Launcher
{
    [STAThread]
    static int Main()
    {
        string here = AppDomain.CurrentDomain.BaseDirectory, data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DM Companion");
        // The installer looks for this name, so it can ask you to close the program before replacing it.
        using (Mutex running = new Mutex(false, "DMCompanionRunning"))
        {
            StringBuilder said = new StringBuilder(); int code = 1;
            try
            {
                ProcessStartInfo start = new ProcessStartInfo(Path.Combine(here, "runtime\\node.exe"), "\"" + Path.Combine(here, "app\\engine\\cli.mjs") + "\" app");
                start.UseShellExecute = false; start.CreateNoWindow = true; start.RedirectStandardError = true; start.StandardErrorEncoding = Encoding.UTF8; start.WorkingDirectory = here;
                start.EnvironmentVariables["TRAILER_FFMPEG"] = Path.Combine(here, "runtime\\ffmpeg.exe");
                start.EnvironmentVariables["TRAILER_NARRATOR"] = Path.Combine(data, "narrator");
                start.EnvironmentVariables["DM_DATA"] = data;
                start.EnvironmentVariables["DM_VIDEOS"] = Environment.GetFolderPath(Environment.SpecialFolder.MyVideos);
                start.EnvironmentVariables["DM_DOCUMENTS"] = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                using (Process program = Process.Start(start))
                {
                    program.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e) { if (e.Data != null) lock (said) { said.AppendLine(e.Data); if (said.Length > 4000) said.Remove(0, said.Length - 4000); } };
                    program.BeginErrorReadLine(); program.WaitForExit(); code = program.ExitCode;
                }
            }
            catch (Exception e) { said.AppendLine(e.Message); }
            if (code != 0) MessageBox.Show("DM Companion had to stop.\n\n" + said.ToString().Trim(), "DM Companion", MessageBoxButtons.OK, MessageBoxIcon.Error);
            GC.KeepAlive(running); return code;
        }
    }
}
