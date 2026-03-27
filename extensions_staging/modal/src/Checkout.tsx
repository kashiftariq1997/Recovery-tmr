import {
  reactExtension,
  useApi,
  Divider,
  Link,
  Modal,
  SkeletonImage,
  SkeletonText,
  SkeletonTextBlock,
  BlockLayout,
  View,
  useSettings,
  Image,
  TextBlock,
  useTranslate,
} from '@shopify/ui-extensions-react/checkout';

export default reactExtension(
  'purchase.checkout.block.render',
  () => <Extension />,
);

function Extension() {
  const { ui } = useApi();
  const translate = useTranslate();
  const { modal_trigger, modal_title, modal_picture, modal_content } = useSettings<{
    modal_trigger: string;
    modal_title: string;
    modal_picture: string;
    modal_content: string;
  }>();

  return (
    <Link
      overlay={
        <Modal
          padding
          size='large'
          title={modal_title ?? translate("modalDefaultTitle")}
        >
          <BlockLayout rows={['auto', 'auto', 'fill']} spacing={['base', 'base']}>
            <Divider />
            <View>
              {modal_picture ? (
                <Image
                  source={modal_picture}
                  aspectRatio={1}
                  fit={'contain'}
                />
              ) : (
                <SkeletonImage
                  inlineSize={`${100}%`}
                  aspectRatio={1}
                />
              )}
            </View>
            <View padding="base">
              {modal_content ? (
                <TextBlock>
                  {modal_content}
                </TextBlock>
              ) : (
                <SkeletonTextBlock lines={15} />
              )}
            </View>
          </BlockLayout>
          
        </Modal>
      }
    >
      {modal_trigger ?? translate("modalDefaultTrigger")}
    </Link>
  );
}
