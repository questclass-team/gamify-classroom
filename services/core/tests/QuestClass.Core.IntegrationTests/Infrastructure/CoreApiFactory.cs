using System.Security.Cryptography;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using QuestClass.Core.Common.Game;
using QuestClass.Core.Features.Auth.Shared.Ldap;
using QuestClass.Core.Features.Quizzes.Shared;

namespace QuestClass.Core.IntegrationTests.Infrastructure
{
    public sealed class CoreApiFactory : WebApplicationFactory<Program>
    {
        /// <summary>
        /// Random for every test run: a key-like literal in the repository would be reported by the secret scan.
        /// </summary>
        public static readonly string JwtSecret = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

        public const string BootstrapAdminLogin = "admin";

        private readonly string _connectionString;

        /// <summary>Uploaded files of this test run; removed with the factory.</summary>
        public string MediaRoot { get; } = Path.Combine(Path.GetTempPath(), $"questclass-media-{Guid.NewGuid():N}");

        /// <summary>Stands in for Game's rewards endpoint; cleared between tests.</summary>
        public FakeGameRewards GameRewards { get; } = new();

        public CoreApiFactory(string connectionString)
        {
            _connectionString = connectionString;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:Core", _connectionString);

            // Only satisfies startup validation: API tests use FakeLdapAuthenticator below.
            builder.UseSetting("Ldap:Host", "ldap.invalid");
            builder.UseSetting("Ldap:BaseDn", "dc=labs,dc=questclass,dc=test");

            builder.UseSetting("Jwt:Secret", JwtSecret);
            builder.UseSetting("Media:Root", MediaRoot);
            builder.UseSetting("Bootstrap:AdminLogins", BootstrapAdminLogin);

            // All tests share one client address; a dedicated test lowers this to check the limiter.
            builder.UseSetting("RateLimiting:LoginPermitsPerMinute", "10000");

            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<ILdapAuthenticator>();
                services.AddSingleton<ILdapAuthenticator, FakeLdapAuthenticator>();

                services.RemoveAll<IGameRewards>();
                services.AddSingleton<IGameRewards>(GameRewards);

                // Tests run QuizSweep themselves; on its own schedule it could change a test's data halfway.
                services.Remove(services.Single(service => service.ImplementationType == typeof(QuizSweepService)));
            });
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);

            if (disposing && Directory.Exists(MediaRoot))
            {
                Directory.Delete(MediaRoot, recursive: true);
            }
        }
    }
}
