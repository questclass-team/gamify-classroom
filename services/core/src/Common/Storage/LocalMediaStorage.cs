using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace QuestClass.Core.Common.Storage
{
    /// <summary>Files on the local disk (the Docker volume) under <see cref="MediaOptions.Root"/>.</summary>
    public sealed partial class LocalMediaStorage : IMediaStorage
    {
        private readonly string _root;
        private readonly ILogger<LocalMediaStorage> _logger;

        public LocalMediaStorage(IOptions<MediaOptions> options, ILogger<LocalMediaStorage> logger)
        {
            _root = Path.GetFullPath(options.Value.Root);
            _logger = logger;
        }

        public async Task<string> SaveAsync(
            string folder,
            string extension,
            Stream content,
            CancellationToken cancellationToken = default)
        {
            var key = $"{folder}/{Guid.NewGuid():N}.{extension}";

            if (!IsValidKey(key))
            {
                throw new ArgumentException($"'{folder}' and '{extension}' do not make a valid media key.");
            }

            var path = PathOf(key);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);

            try
            {
                await using var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None);
                await content.CopyToAsync(file, cancellationToken);
            }
            catch
            {
                File.Delete(path);
                throw;
            }

            return key;
        }

        public Stream? OpenRead(string key)
        {
            if (!IsValidKey(key))
            {
                return null;
            }

            try
            {
                return new FileStream(PathOf(key), FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true);
            }
            catch (FileNotFoundException)
            {
                return null;
            }
            catch (DirectoryNotFoundException)
            {
                return null;
            }
        }

        public void Delete(string key)
        {
            if (!IsValidKey(key))
            {
                return;
            }

            try
            {
                File.Delete(PathOf(key));
            }
            catch (IOException exception)
            {
                // The row is already gone; an orphaned file is harmless and must not fail the request.
                _logger.LogWarning(exception, "Media file could not be deleted. Key: {Key}", key);
            }
        }

        /// <summary>Only keys this storage makes: a known folder and a 32-hex-digit name with a short extension.</summary>
        private static bool IsValidKey(string key)
        {
            return KeyPattern().IsMatch(key);
        }

        private string PathOf(string key)
        {
            return Path.Combine(_root, key.Replace('/', Path.DirectorySeparatorChar));
        }

        [GeneratedRegex("^(activities|banners|submissions)/[0-9a-f]{32}\\.[a-z0-9]{1,5}$")]
        private static partial Regex KeyPattern();
    }
}
