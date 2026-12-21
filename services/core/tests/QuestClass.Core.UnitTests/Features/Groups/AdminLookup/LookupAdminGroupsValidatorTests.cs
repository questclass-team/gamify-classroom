using QuestClass.Core.Features.Groups.AdminLookup;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Groups.AdminLookup
{
    public sealed class LookupAdminGroupsValidatorTests
    {
        private readonly LookupAdminGroupsValidator _validator = new();

        [Fact]
        public void Validate_WhenThereAreFiftyIds_ShouldPass()
        {
            var ids = string.Join(',', Enumerable.Range(0, 50).Select(_ => Guid.CreateVersion7()));

            _validator.Validate(new LookupAdminGroupsRequest { Ids = ids }).IsValid.ShouldBeTrue();
        }

        [Fact]
        public void Validate_WhenAnIdRepeats_ShouldCountItOnce()
        {
            var id = Guid.CreateVersion7().ToString();
            var ids = string.Join(',', Enumerable.Repeat(id, 60));

            _validator.Validate(new LookupAdminGroupsRequest { Ids = ids }).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData(" , ,")]
        public void Validate_WhenThereAreNoIds_ShouldFailOnIds(string? ids)
        {
            var error = _validator.Validate(new LookupAdminGroupsRequest { Ids = ids }).Errors.ShouldHaveSingleItem();

            error.PropertyName.ShouldBe("Ids");
            error.ErrorMessage.ShouldBe("Give 1 to 50 group ids.");
        }

        [Fact]
        public void Validate_WhenThereAreMoreThanFiftyIds_ShouldFailOnIds()
        {
            var ids = string.Join(',', Enumerable.Range(0, 51).Select(_ => Guid.CreateVersion7()));

            _validator.Validate(new LookupAdminGroupsRequest { Ids = ids })
                .Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("Ids");
        }
    }
}
