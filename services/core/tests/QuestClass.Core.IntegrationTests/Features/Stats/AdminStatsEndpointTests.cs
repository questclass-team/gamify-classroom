using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Stats.GetAdminStats;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Stats
{
    public sealed class AdminStatsEndpointTests : IntegrationTestBase
    {
        private const string Url = "/api/core/admin/stats";

        public AdminStatsEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Get_ShouldCountAccountsGroupsAndRecentSignIns()
        {
            var now = DateTimeOffset.UtcNow;
            var admin = await AddUserAsync("admin", Role.Admin);
            var teacher = await AddUserAsync("nauczyciel", Role.Teacher);
            await AddUserAsync("nauczyciel2", Role.Teacher);
            var recent = await AddUserAsync("student1");
            var longAgo = await AddUserAsync("student2");
            await AddUserAsync("student3");
            var deleted = await AddUserAsync("student4");
            await SetLastLoginAsync(admin, now);
            await SetLastLoginAsync(teacher, now.AddDays(-10));
            await SetLastLoginAsync(recent, now.AddDays(-2));
            await SetLastLoginAsync(longAgo, now.AddDays(-40));
            await SetLastLoginAsync(deleted, now.AddDays(-1));
            await SoftDeleteAsync(deleted);
            await AddGroupAsync(teacher, "Aktywna 1");
            await AddGroupAsync(teacher, "Aktywna 2");
            await AddGroupAsync(teacher, "Archiwum", now.AddDays(-5));
            await SoftDeleteAsync(await AddGroupAsync(teacher, "Usunięta"));

            var response = await SendAsAsync(admin, HttpMethod.Get, Url);

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await response.Content.ReadFromJsonAsync<AdminStatsResponse>()).ShouldBe(new AdminStatsResponse(
                new AccountStats(Total: 6, Admins: 1, Teachers: 2, Students: 3, Deleted: 1, NeverLoggedIn: 2),
                new GroupStats(Active: 2, Archived: 1),
                new ActiveUserStats(Last7Days: 2, Last30Days: 3)));
        }

        [Fact]
        public async Task Get_ShouldReturnTheShapeTheFrontendReads()
        {
            var admin = await AddUserAsync("admin", Role.Admin);

            var body = await (await SendAsAsync(admin, HttpMethod.Get, Url)).Content.ReadFromJsonAsync<JsonElement>();

            // frontend/src/api/adminStats.ts: AdminStats
            body.EnumerateObject().Select(property => property.Name).ShouldBe(["accounts", "groups", "activeUsers"]);
            body.GetProperty("accounts").EnumerateObject().Select(property => property.Name)
                .ShouldBe(["total", "admins", "teachers", "students", "deleted", "neverLoggedIn"]);
            body.GetProperty("activeUsers").EnumerateObject().Select(property => property.Name)
                .ShouldBe(["last7Days", "last30Days"]);
        }

        [Theory]
        [InlineData(Role.Teacher)]
        [InlineData(Role.Student)]
        public async Task Get_ForAnyoneButAnAdmin_ShouldBeForbidden(Role role)
        {
            var caller = await AddUserAsync("ktos", role);

            await (await SendAsAsync(caller, HttpMethod.Get, Url)).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        }

        [Fact]
        public async Task Get_WithoutAToken_ShouldBeUnauthorized()
        {
            await (await Client.GetAsync(Url)).ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        private async Task SetLastLoginAsync(User user, DateTimeOffset lastLoginAt)
        {
            using var scope = CreateScope();

            await scope.ServiceProvider.GetRequiredService<CoreDbContext>().Users
                .Where(stored => stored.Id == user.Id)
                .ExecuteUpdateAsync(setters => setters.SetProperty(stored => stored.LastLoginAt, lastLoginAt));
        }
    }
}
