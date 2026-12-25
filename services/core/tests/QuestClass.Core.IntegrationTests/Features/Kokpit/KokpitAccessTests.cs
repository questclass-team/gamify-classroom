using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Kokpit
{
    /// <summary>Who gets into the Kokpit endpoints at all (NFR-02).</summary>
    public sealed class KokpitAccessTests : IntegrationTestBase
    {
        private const string Id = "01a27edb-4a72-7b98-b6a1-e92f770b3d97";

        public KokpitAccessTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        public static TheoryData<string, string> Endpoints => new()
        {
            { "GET", "agenda?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z" },
            { "GET", "notes" },
            { "POST", "notes" },
            { "PATCH", $"notes/{Id}" },
            { "DELETE", $"notes/{Id}" },
            { "GET", "folders" },
            { "POST", "folders" },
            { "PATCH", $"folders/{Id}" },
            { "DELETE", $"folders/{Id}" },
            { "PUT", $"folders/{Id}/groups/{Id}" },
            { "DELETE", $"folders/{Id}/groups/{Id}" }
        };

        [Theory]
        [MemberData(nameof(Endpoints))]
        public async Task Kokpit_ForAnAdmin_ShouldBeForbidden(string method, string path)
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var response = await SendAsAsync(admin, new HttpMethod(method), $"/api/core/me/{path}", Body(method));

            await response.ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        }

        [Theory]
        [MemberData(nameof(Endpoints))]
        public async Task Kokpit_WithoutAToken_ShouldBeUnauthorized(string method, string path)
        {
            var request = new HttpRequestMessage(new HttpMethod(method), $"/api/core/me/{path}")
            {
                Content = Body(method) is { } body ? JsonContent.Create(body) : null
            };

            await (await Client.SendAsync(request)).ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        [Theory]
        [InlineData(Role.Teacher)]
        [InlineData(Role.Student)]
        public async Task Kokpit_ForATeacherOrAStudent_ShouldOpen(Role role)
        {
            var caller = await AddUserAsync("ktos", role);

            foreach (var path in new[] { "agenda?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z", "notes", "folders" })
            {
                (await SendAsAsync(caller, HttpMethod.Get, $"/api/core/me/{path}")).StatusCode.ShouldBe(HttpStatusCode.OK);
            }
        }

        private static object? Body(string method)
        {
            return method is "POST" or "PATCH" ? new { name = "Folder", text = "Notatka", color = "azure" } : null;
        }
    }
}
