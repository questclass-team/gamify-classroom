using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using QuestClass.Core.Common.Storage;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Storage
{
    public sealed class LocalMediaStorageTests : IDisposable
    {
        private readonly string _root = Path.Combine(Path.GetTempPath(), $"questclass-media-unit-{Guid.NewGuid():N}");
        private readonly LocalMediaStorage _storage;

        public LocalMediaStorageTests()
        {
            _storage = new LocalMediaStorage(
                Options.Create(new MediaOptions { Root = _root }),
                NullLogger<LocalMediaStorage>.Instance);
        }

        public void Dispose()
        {
            if (Directory.Exists(_root))
            {
                Directory.Delete(_root, recursive: true);
            }
        }

        [Fact]
        public async Task SaveAsync_ShouldStoreUnderARandomKeyThatOpensAndDeletes()
        {
            var key = await _storage.SaveAsync(MediaFolders.Activities, "pdf", new MemoryStream("%PDF-1.4"u8.ToArray()));
            var other = await _storage.SaveAsync(MediaFolders.Activities, "pdf", new MemoryStream("%PDF-1.4"u8.ToArray()));

            key.ShouldMatch("^activities/[0-9a-f]{32}\\.pdf$");
            other.ShouldNotBe(key);
            await using (var stream = _storage.OpenRead(key)!)
            {
                using var reader = new StreamReader(stream);
                (await reader.ReadToEndAsync()).ShouldBe("%PDF-1.4");
            }

            _storage.Delete(key);

            _storage.OpenRead(key).ShouldBeNull();
            _storage.OpenRead(other).ShouldNotBeNull().Dispose();
            Should.NotThrow(() => _storage.Delete(key));
        }

        [Theory]
        [InlineData(MediaFolders.Activities)]
        [InlineData(MediaFolders.Banners)]
        [InlineData(MediaFolders.Submissions)]
        public async Task SaveAsync_InEveryFolderOfTheService_ShouldOpenAgain(string folder)
        {
            var key = await _storage.SaveAsync(folder, "txt", new MemoryStream("Praca"u8.ToArray()));

            key.ShouldStartWith($"{folder}/");
            _storage.OpenRead(key).ShouldNotBeNull().Dispose();
        }

        [Theory]
        [InlineData("../appsettings.json")]
        [InlineData("activities/../../secret.pdf")]
        [InlineData("activities\0123456789abcdef0123456789abcdef.pdf")]
        [InlineData("/etc/passwd")]
        [InlineData("other/0123456789abcdef0123456789abcdef.pdf")]
        [InlineData("activities/0123456789ABCDEF0123456789ABCDEF.pdf")]
        [InlineData("activities/0123456789abcdef0123456789abcdef")]
        public void OpenRead_ShouldRefuseKeysTheStorageNeverMakes(string key)
        {
            _storage.OpenRead(key).ShouldBeNull();
            Should.NotThrow(() => _storage.Delete(key));
        }

        [Fact]
        public async Task SaveAsync_WithAFolderOrExtensionOutsideTheRules_ShouldThrow()
        {
            await Should.ThrowAsync<ArgumentException>(() => _storage.SaveAsync("../x", "pdf", new MemoryStream()));
            await Should.ThrowAsync<ArgumentException>(() => _storage.SaveAsync(MediaFolders.Banners, "p/ng", new MemoryStream()));
        }
    }
}
