using QuestClass.Core.Entities;
using QuestClass.Core.Features.Users.ListAccounts;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Users.ListAccounts
{
    public sealed class ListAccountsValidatorTests
    {
        private readonly ListAccountsValidator _validator = new();

        [Fact]
        public void Validate_WhenNothingIsGiven_ShouldPass()
        {
            _validator.Validate(new ListAccountsRequest()).IsValid.ShouldBeTrue();
        }

        [Fact]
        public void Validate_WhenEveryFilterIsRight_ShouldPass()
        {
            var request = new ListAccountsRequest
            {
                Query = "Wójcik",
                Role = "Teacher",
                LastLoginBefore = "2026-12-01T00:00:00Z",
                NeverLoggedIn = "false",
                Status = "deleted",
                Page = "2",
                PageSize = "100"
            };

            _validator.Validate(request).IsValid.ShouldBeTrue();
        }

        [Theory]
        [MemberData(nameof(WrongValues))]
        public void Validate_WhenAValueIsWrong_ShouldNameIt(ListAccountsRequest request, string field, string message)
        {
            var error = _validator.Validate(request).Errors.ShouldHaveSingleItem();

            error.PropertyName.ShouldBe(field);
            error.ErrorMessage.ShouldBe(message);
        }

        public static TheoryData<ListAccountsRequest, string, string> WrongValues()
        {
            return new TheoryData<ListAccountsRequest, string, string>
            {
                { new ListAccountsRequest { Query = new string('a', 101) }, "Query", "The query may have at most 100 characters." },
                { new ListAccountsRequest { Role = "nauczyciel" }, "Role", "Role must be admin, teacher or student." },
                { new ListAccountsRequest { LastLoginBefore = "wczoraj" }, "LastLoginBefore", "LastLoginBefore must be an ISO 8601 date and time." },
                {
                    new ListAccountsRequest { LastLoginBefore = "2026-12-01T00:00:00Z", NeverLoggedIn = "true" },
                    "LastLoginBefore",
                    "LastLoginBefore cannot be combined with NeverLoggedIn."
                },
                { new ListAccountsRequest { NeverLoggedIn = "tak" }, "NeverLoggedIn", "NeverLoggedIn must be true or false." },
                { new ListAccountsRequest { Status = "all" }, "Status", "Status must be active or deleted." },
                { new ListAccountsRequest { Page = "0" }, "Page", "Page must be a whole number from 1." },
                { new ListAccountsRequest { PageSize = "101" }, "PageSize", "PageSize must be from 1 to 100." }
            };
        }

        [Fact]
        public void ToFilter_ShouldReadEveryValue()
        {
            var filter = new ListAccountsRequest
            {
                Query = "  wójcik ",
                Role = "STUDENT",
                NeverLoggedIn = "True",
                Status = "Deleted"
            }.ToFilter();

            filter.Query.ShouldBe("wójcik");
            filter.Role.ShouldBe(Role.Student);
            filter.LastLoginBefore.ShouldBeNull();
            filter.NeverLoggedIn.ShouldBeTrue();
            filter.Deleted.ShouldBeTrue();
        }

        [Fact]
        public void ToFilter_WhenNothingIsGiven_ShouldListEveryActiveAccount()
        {
            new ListAccountsRequest().ToFilter()
                .ShouldBe(new QuestClass.Core.Repositories.AdminUserFilter());
        }
    }
}
